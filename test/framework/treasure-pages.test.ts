import assert from 'node:assert/strict';
import { after, test, type TestContext } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage, type TestRunResult } from 'alemonjs/testing';
import handler from '../../src/response/treasures/res';
import { businessEnvelope, gameFixture } from './fixture';

after(async () => shutdownLogger());
const zero = { physicalAttack: 0, magicAttack: 0, physicalDefense: 0, magicDefense: 0, hp: 0 };
function item(id: number, rarity = Math.floor(id / 100), owned = true) {
  return {
    definition: {
      id,
      name: `宝物${id}`,
      rarity,
      rarityName: ['普通', '优秀', '精良', '稀有', '史诗', '神话'][rarity - 1],
      baseAttributes: zero,
      perLevelAttributes: zero,
      basePercentAttributes: zero,
      effectDescription: rarity >= 4 ? `生活效果${id}` : '',
      stageValues: [] as string[],
      maxGrade: rarity >= 5 ? 24 : 15,
      weight: 1
    },
    owned,
    grade: owned ? 1 : 0,
    gradeName: owned ? '星尘1' : '',
    level: owned ? 1 : 0,
    fragments: owned ? 0 : 9,
    duplicates: 0,
    attributes: { ...zero, hp: id },
    percentAttributes: { ...zero, hp: 0.5 },
    currentEffect: rarity >= 4 ? '5%' : '',
    nextLevelCost: 100,
    promotion: null as { duplicates: number; xianYun: number; requirements: string[] } | null,
    canUpgrade: owned,
    canPromote: false
  };
}
const overview = (items: ReturnType<typeof item>[]) => ({
  experience: 100,
  xianYun: 5,
  levelCap: 10,
  version: 1,
  decompositionValues: [],
  records: [],
  fortune: { score: 1, level: 1, maxLevel: 20, nextThreshold: 3 as number | null, bonus: { critRate: 1, hitRate: 1, dodgeRate: 1, critDamage: 5 } },
  items
});

function view(result: TestRunResult) {
  assert.equal(result.messages.length, 1);
  const message = result.messages[0];

  assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  const walk = (nodes: unknown[]) => {
    for (const raw of nodes) {
      if (!raw || typeof raw !== 'object') continue;
      const node = raw as Record<string, unknown>;

      if (node.type === 'MD.button') {
        assert.equal((node.options as Record<string, unknown>)?.autoEnter, false);
      }
      if (Array.isArray(node.value)) walk(node.value);
    }
  };

  walk(message.nodes);
  assert.ok(!JSON.stringify(message.nodes).includes('show='));

  return inspectMessage(message.nodes);
}

async function run(t: TestContext, data: ReturnType<typeof overview>, command: string) {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
  const delivered = await app.runHandler(handler, app.events.privateMessage({ text: command, platform: 'qq-bot' }));
  const result = view(delivered);

  assert.equal(requests.length, 1);
  assert.ok(requests[0].path.endsWith('/treasures.overview'));

  return { ...result, nodes: delivered.messages[0].nodes.flatMap(node => node.type === 'Markdown' ? node.value : []) };
}

test('宝物默认展示全部已激活宝物，多个品质时提供筛选', async t => {
  const result = await run(t, overview([item(101), item(401), item(601, 6, false)]), '/宝物');

  assert.match(result.text, /^我的宝物/m);
  assert.match(result.text, /已激活 2 件宝物/);
  assert.match(result.text, /宝物101 #101/);
  assert.match(result.text, /宝物401 #401/);
  assert.match(result.text, /星尘1 · Lv\.1/);
  assert.doesNotMatch(result.text, /宝物601|鸿蒙气运 1\/20级|碎片/);
  assert.ok(result.commands.includes('/宝物 品质 1'));
  assert.ok(result.commands.includes('/宝物 品质 4'));
  assert.ok(!result.commands.includes('/宝物 品质 6'));
  assert.ok(result.commands.includes('/宝物 详情 101'));
  assert.ok(result.commands.includes('/宝物 详情 401'));
  const itemQuote = result.nodes.find(node => node.type === 'MD.blockquote' && JSON.stringify(node.value).includes('/宝物 详情 101'));
  assert.ok(itemQuote?.type === 'MD.blockquote' && JSON.stringify(itemQuote.value).includes('宝物101'));
});

test('默认展示全部已有品质，空账户和指定未拥有档有明确空态', async t => {
  const owned = overview([item(301), item(501), item(101, 1, false)]);
  const defaultView = await run(t, owned, '/宝物');

  assert.match(defaultView.text, /宝物301/);
  assert.match(defaultView.text, /宝物501/);
  assert.doesNotMatch(defaultView.text, /宝物101/);
  const missing = await run(t, owned, '/宝物 品质 1');

  assert.match(missing.text, /尚未拥有普通宝物/);
  assert.doesNotMatch(missing.text, /宝物301|宝物501/);
  const empty = await run(t, overview([item(401, 4, false)]), '/宝物');

  assert.match(empty.text, /尚未拥有宝物/);
  assert.doesNotMatch(empty.text, /宝物401|碎片/);
  assert.ok(!empty.commands.some(command => command.startsWith('/宝物 品质 ')));
  assert.ok(empty.commands.includes('/上古遗珍'));
});

test('旧图鉴指令只转到新的持有页，不再展示混合气运与未拥有图鉴', async t => {
  const result = await run(t, overview([item(504), item(601, 6, false)]), '/宝物 图鉴');

  assert.match(result.text, /宝物504/);
  assert.doesNotMatch(result.text, /宝物601|全部图鉴|分解与仙蕴|鸿蒙气运 · Lv|鸿蒙气运 1\/20/);
  assert.ok(!result.commands.includes('/宝物 气运'));
  assert.ok(!result.commands.some(command => command.startsWith('/宝物 品质 ')));
  assert.ok(!result.commands.some(command => command.startsWith('/宝物 图鉴')));
});

test('品质筛选只列对应档，6件分页保留所选品质', async t => {
  // A larger same-rarity catalog verifies pagination without changing the live catalog.
  const data = overview([...Array.from({ length: 7 }, (_, index) => item(101 + index)), item(401)]);
  const first = await run(t, data, '/宝物 品质 1');

  assert.match(first.text, /第1\/2页/);
  assert.ok(first.commands.includes('/宝物 品质 1 p2'));
  assert.ok(!first.commands.some(command => command.startsWith('/宝物 详情 107')));
  assert.equal(first.commands.filter(command => command.startsWith('/宝物 详情 ')).length, 6);
  const second = await run(t, data, '/宝物 品质 1 p2');

  assert.match(second.text, /宝物107/);
  assert.doesNotMatch(second.text, /宝物101|宝物401/);
  assert.ok(second.commands.includes('/宝物 品质 1 p1'));
  const purple = await run(t, data, '/宝物 品质 4');

  assert.match(purple.text, /宝物401/);
  assert.doesNotMatch(purple.text, /宝物101|宝物107/);
});

test('全部列表可翻到其他品质，单品质档没有多余筛选', async t => {
  const data = overview([...Array.from({ length: 6 }, (_, index) => item(101 + index)), item(401)]);
  const first = await run(t, data, '/宝物');
  assert.match(first.text, /第1\/2页/);
  assert.ok(first.commands.includes('/宝物 p2'));
  const second = await run(t, data, '/宝物 p2');
  assert.match(second.text, /宝物401/);
  assert.ok(second.commands.includes('/宝物 p1'));

  const single = await run(t, overview([item(401)]), '/宝物');
  assert.ok(!single.commands.some(command => command === '/宝物' || command.startsWith('/宝物 品质 ')));
  assert.ok(!single.commands.includes('/上古遗珍'));
});

test('从宝物列表进入详情后恢复原品质和页码', async t => {
  // Include an extra fixture entry to exercise page two within one quality.
  const data = overview([item(100, 1), ...Array.from({ length: 6 }, (_, index) => item(101 + index)), item(401)]);
  for (const [source, id, hidden] of [
    ['/宝物 品质 4', 401, 101],
    ['/宝物 p2', 401, 101],
    ['/宝物 品质 1 p2', 106, 401]
  ] as const) {
    const list = await run(t, data, source);
    const detail = list.commands.find(command => command.startsWith(`/宝物 详情 ${id} `));
    assert.ok(detail);
    const page = await run(t, data, detail);
    const back = page.nodes.find(node => node.type === 'MD.button' && node.value === '‹返回›');
    const returnCommand = back?.type === 'MD.button' ? back.options?.data : undefined;
    assert.equal(returnCommand, source);
    const returned = await run(t, data, returnCommand!);
    assert.match(returned.text, new RegExp(`宝物${id} #${id}`));
    assert.doesNotMatch(returned.text, new RegExp(`宝物${hidden} #${hidden}`));
  }

  const direct = await run(t, data, '/宝物 详情 401');
  assert.ok(direct.commands.includes('/宝物'));
});

test('鸿蒙气运独立展示两页导航，满级不计算虚构的下级差额', async t => {
  const data = overview([item(101)]);
  const result = await run(t, data, '/宝物 气运');

  assert.match(result.text, /根据宝物培养程度，气运会逐渐累积/);
  assert.match(result.text, /鸿蒙气运 · Lv\.1/);
  assert.match(result.text, /当前进度 1/);
  assert.match(result.text, /下级累计 3 · 还差 2/);
  assert.match(result.text, /当前效果\n\n> 命中率 \+1% · 闪避率 \+1%\n> 暴击率 \+1% · 暴伤 \+5%/);
  assert.ok(result.nodes.some(node => node.type === 'MD.bold' && node.value === '鸿蒙气运 · Lv.1'));
  assert.ok(result.nodes.some(node => node.type === 'MD.text' && node.value === '当前效果'));
  assert.doesNotMatch(result.text, /宝物101|宝物经验/);
  data.fortune = { ...data.fortune, level: 20, score: 350, nextThreshold: null };
  const max = await run(t, data, '/宝物 气运');

  assert.match(max.text, /已达最高气运等级/);
  assert.doesNotMatch(max.text, /下级累计|还差/);
});

test('效果总览只汇总已拥有宝物的战斗属性与当前生活效果', async t => {
  const data = overview([item(101), item(504), item(604, 6, false)]);
  data.items[1].currentEffect = '炼丹时，3%概率返还本炉整份实际消耗药材。';
  const result = await run(t, data, '/宝物 效果');

  assert.match(result.text, /生命 \+605/);
  assert.match(result.text, /生命 \+1%/);
  assert.match(result.text, /宝物504 #504\n> 炼丹时，3%概率返还本炉整份实际消耗药材。/);
  assert.doesNotMatch(result.text, /生活效果504|当前：3%/);
  assert.doesNotMatch(result.text, /宝物604|生活效果604|生命 \+1,209/);
  assert.ok(result.commands.includes('/宝物 气运'));
});

test('效果总览按六项生活特效分页，每页保留全体战斗属性', async t => {
  const effects = [401, 402, 403, 404, 405, 406, 501].map(id => ({ ...item(id), currentEffect: `生效特效${id}` }));
  const data = overview([...effects, { ...item(601, 6, false), currentEffect: '未激活特效' }]);
  const first = await run(t, data, '/宝物 效果总览');
  assert.match(first.text, /第1\/2页/);
  assert.match(first.text, /生命 \+2,922/);
  assert.equal(first.text.match(/生效特效\d+/g)?.length, 6);
  assert.doesNotMatch(first.text, /生效特效501|未激活特效/);

  const next = first.commands.find(command => command === '/宝物 效果 p2');
  assert.ok(next);
  const second = await run(t, data, next);
  assert.match(second.text, /生命 \+2,922/);
  assert.deepEqual(second.text.match(/生效特效\d+/g), ['生效特效501']);
  assert.ok(second.commands.includes('/宝物 效果 p1'));
  const fortune = second.commands.find(command => command === '/宝物 气运 p2');
  assert.ok(fortune);
  assert.ok(first.commands.includes('/宝物 气运'));
  const fortunePage = await run(t, data, fortune);
  const back = fortunePage.nodes.find(node => node.type === 'MD.button' && node.value === '‹返回›');
  const returnCommand = back?.type === 'MD.button' ? back.options?.data : undefined;
  assert.equal(returnCommand, '/宝物 效果 p2');
  const returned = await run(t, data, returnCommand!);
  assert.match(returned.text, /第2\/2页/);
  assert.deepEqual(returned.text.match(/生效特效\d+/g), ['生效特效501']);
});

function shennong() {
  const base = item(504);
  const effect = '炼丹成功、失败时，均有概率返还本炉整份实际消耗药材';

  return {
    ...base,
    definition: {
      ...base.definition,
      name: '神农鼎',
      baseAttributes: { ...zero, hp: 600 },
      perLevelAttributes: { ...zero, hp: 12 },
      effectDescription: effect,
      stageValues: ['3%', '6%', '10%', '15%']
    },
    gradeName: '星尘1阶',
    attributes: { ...zero, hp: 600 },
    percentAttributes: { ...zero, hp: 2 },
    currentEffect: '炼丹时，3%概率返还本炉整份实际消耗药材。',
    fragments: 2,
    duplicates: 1,
    nextLevelCost: 20,
    promotion: { duplicates: 1, xianYun: 0, requirements: [] },
    canUpgrade: false,
    canPromote: false,
    upgradePreview: { grade: 1, gradeName: '星尘1阶', level: 2, attributes: { ...zero, hp: 612 }, percentAttributes: { ...zero, hp: 2 } },
    promotionPreview: { grade: 2, gradeName: '星尘2阶', level: 1, attributes: { ...zero, hp: 780 }, percentAttributes: { ...zero, hp: 2 } }
  };
}

for (const [grade, immortalRank, rate] of [[17, 2, '15.3%'], [24, 9, '18%']] as const) {
  test(`仙藏${immortalRank}当前特效保留服务端精确比例，图鉴隐藏效果数值`, async t => {
    const effect = `炼丹时，${rate}概率返还本炉消耗的全部药材。`;
    const entry = {
      ...shennong(), grade, gradeName: `仙藏${immortalRank}阶`, currentEffect: effect,
      promotion: null, promotionPreview: undefined, upgradePreview: undefined
    };
    const data = overview([entry]);

    for (const command of ['/宝物 详情 504', '/宝物 效果']) {
      const result = await run(t, data, command);

      assert.ok(result.text.includes(effect));
      assert.doesNotMatch(result.text, /炼丹时，15%概率/);
    }
    const definition = { ...entry.definition, effectDescription: effect };
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, [definition]));
    const catalog = view(await app.runHandler(handler, app.events.privateMessage({
      text: '/上古遗珍 图鉴 品质 5', platform: 'qq-bot'
    })));

    assert.match(catalog.text, /神农鼎/);
    assert.match(catalog.text, /炼丹时，一定概率返还本炉消耗的全部药材/);
    assert.ok(!catalog.text.includes(rate));
    assert.doesNotMatch(catalog.text, /星尘|晓月|纯阳|仙藏|3%|6%|10%|15%/);
    assert.equal(requests.length, 1);
    assert.ok(requests[0].path.endsWith('/treasures.catalog'));
  });
}

test('详情展示服务端升品条件，属性变化留在确认预览', async t => {
  const humanPen = {
    ...shennong(),
    definition: { ...shennong().definition, id: 502, name: '人皇笔' },
    grade: 15,
    gradeName: '纯阳5',
    level: 58,
    duplicates: 3,
    promotionProgress: {
      targetGradeName: '仙藏1阶',
      requirements: [
        { type: 'activated', required: 24, available: 23, missing: 1 },
        { type: 'duplicates', required: 3, available: 3, missing: 0 },
        { type: 'xianYun', required: 500, available: 160, missing: 340 }
      ]
    }
  };
  const result = await run(t, { ...overview([humanPen]), experience: 322, xianYun: 160, levelCap: 60 }, '/宝物 详情 502 品质 5');

  assert.match(result.text, /人皇笔 #502/);
  assert.match(result.text, /等级：纯阳5 · 58\/60/);
  assert.match(result.text, /升至 仙藏1/);
  assert.match(result.text, /激活宝物 24 种 · 现有 23 种 · 还差 1 种/);
  assert.match(result.text, /同名重复本体 3 件 · 现有 3 件/);
  assert.match(result.text, /仙蕴 500 · 现有 160 · 还差 340/);
  assert.doesNotMatch(result.text, /→/);
  for (const command of ['/宝物 升品 502', '/宝物 升级 502', '/宝物 品质 5']) {
    assert.ok(result.commands.includes(command));
  }
});

test('仙藏突破包含本件并显示仙藏总数的缺口', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
    kind: 'promote',
    promotionBlock: {
      treasureId: 502,
      treasureName: '人皇笔',
      kind: 'hardGate',
      recoverPath: 'collection',
      requirement: { type: 'immortal', required: 12, available: 11, missing: 1 }
    }
  }));
  const result = view(await app.runHandler(handler, app.events.privateMessage({ text: '/宝物 升品 502', platform: 'qq-bot' })));

  assert.equal(requests.length, 1);
  assert.ok(requests[0].path.endsWith('/treasures.preview'));
  assert.match(result.text, /达到仙藏1阶或以上的宝物总数未达标/);
  assert.match(result.text, /仙藏宝物总数（含本件） 12 种 · 现有 11 种 · 还差 1 种/);
  assert.ok(result.commands.includes('/宝物'));
  assert.ok(result.commands.includes('/宝物 详情 502'));
  assert.ok(result.commands.every(command => [...command].length <= 80 && !command.startsWith('/确认宝物')));
});

test('升品只提示服务端给出的首项缺口，保留准确的获取和返回入口', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
    kind: 'promote',
    promotionBlock: {
      treasureId: 502,
      treasureName: '人皇笔',
      kind: 'hardGate',
      recoverPath: 'experience',
      requirement: { type: 'level', required: 60, available: 58, missing: 2 },
      experience: { type: 'experience', required: 2155, available: 322, missing: 1833 }
    }
  }));
  const result = view(await app.runHandler(handler, app.events.privateMessage({ text: '/宝物 升品 502', platform: 'qq-bot' })));

  assert.equal(requests.length, 1);
  assert.ok(requests[0].path.endsWith('/treasures.preview'));
  assert.match(result.text, /人皇笔还差 2 级/);
  assert.match(result.text, /宝物经验 2,155 · 现有 322 · 还差 1,833/);
  assert.ok(result.commands.includes('/上古遗珍'));
  assert.ok(result.commands.includes('/宝物 详情 502'));
  assert.ok(result.commands.every(command => [...command].length <= 80 && !command.startsWith('/确认宝物')));
});

test('旧详情缺少预测数据仍可查看预览，满境界等级和满品不提供操作', async t => {
  const legacy = { ...shennong(), upgradePreview: undefined, promotionPreview: undefined };
  const result = await run(t, overview([legacy]), '/宝物 详情 504');

  assert.doesNotMatch(result.text, /生命 \+600 →/);
  assert.ok(result.commands.includes('/宝物 升级 504'));
  assert.ok(result.commands.includes('/宝物 升品 504'));
  legacy.level = 10;
  legacy.grade = 24;
  const capped = await run(t, overview([legacy]), '/宝物 详情 504');

  assert.match(capped.text, /等级已达当前境界上限/);
  assert.match(capped.text, /品级已达上限/);
  assert.ok(!capped.commands.some(command => /\/宝物 (升级|升品) /.test(command)));
});

test('未拥有详情只显示未拥有及当前碎片，修为加成仍按加成文字展示', async t => {
  const absent = await run(t, overview([item(604, 6, false)]), '/宝物 详情 604');

  assert.match(absent.text, /尚未拥有/);
  assert.match(absent.text, /碎片 9\/10/);
  assert.doesNotMatch(absent.text, /战斗属性|特殊属性|升品至|升级至/);
  assert.ok(!absent.commands.some(command => /\/宝物 (升级|升品) /.test(command)));
  const cultivation = shennong();

  cultivation.definition.effectDescription = '所有修为获取提高';
  cultivation.currentEffect = '所有修为获取提高（5%）';
  const gain = await run(t, overview([cultivation]), '/宝物 详情 504');

  assert.match(gain.text, /所有修为获取提高（5%）/);
  assert.doesNotMatch(gain.text, /5%概率/);
});

const upgradeProgress = {
  targetLevel: 59,
  experience: { type: 'experience', required: 1040, available: 322, missing: 718 }
};

test('详情展示升到下一级的经验与精确差额', async t => {
  const treasure = { ...item(502), grade: 15, gradeName: '纯阳5', level: 58, nextLevelCost: 1040, upgradeProgress };

  const result = await run(t, { ...overview([treasure]), experience: 322, levelCap: 60 }, '/宝物 详情 502');

  assert.match(result.text, /升至 59 级需 1,040 宝物经验 · 还差 718/);
  assert.ok(result.commands.includes('/宝物 升级 502'));
});

for (const recovery of ['experience', 'realm'] as const) {
  test(`升级失败展示具体原因及返回入口 · ${recovery}`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
      kind: 'upgrade',
      upgradeBlock: {
        treasureId: 502,
        treasureName: '人皇笔',
        kind: 'hardGate',
        recoverPath: recovery,
        currentLevel: recovery === 'realm' ? 60 : 58,
        levelCap: 60,
        ...(recovery === 'experience' ? { progress: upgradeProgress } : {})
      }
    }));
    const result = view(await app.runHandler(handler, app.events.privateMessage({ text: '/宝物 升级 502', platform: 'qq-bot' })));

    assert.equal(requests.length, 1);
    assert.deepEqual(requests[0].body.arguments, { kind: 'upgrade', treasureId: 502, includeUpgradeBlock: true });
    if (recovery === 'experience') {
      assert.match(result.text, /升到 59 级还差 718 宝物经验/);
      assert.match(result.text, /需要：1,040 经验 · 现有：322 经验/);
      assert.ok(result.commands.includes('/上古遗珍'));
    } else {
      assert.match(result.text, /当前 60 级 · 境界上限 60 级/);
      assert.ok(result.commands.includes('/我的境界'));
    }
    assert.ok(result.commands.includes('/宝物 详情 502'));
    assert.ok(result.commands.every(command => [...command].length <= 80 && !command.startsWith('/确认宝物')));
  });
}

test('宝物按视图请求，旧版完整响应与新版翻页、详情、气运及记录一致', async t => {
  const items = [101, 201, 301, 401, 501, 601].map(id => item(id));
  const records = items.map(({ definition }) => ({
    operationId: String(definition.id), kind: 'upgrade', createdAt: '2026-11-01T08:00:00Z', message: definition.name
  }));
  const full = { ...overview(items), records };
  const last = items[5];
  const list = {
    experience: full.experience, xianYun: full.xianYun, levelCap: full.levelCap,
    page: 2, count: 6, ownedCount: 6, rarities: [1, 2, 3, 4, 5, 6],
    items: [{ id: 601, name: last.definition.name, rarityName: last.definition.rarityName, level: last.level, gradeName: last.gradeName }]
  };

  for (const [text, header, projected] of [
    ['/宝物 p99', 'v1/list/0/99', list],
    ['/宝物 品质 6', 'v1/list/6/1', { ...list, page: 1, count: 1 }],
    ['/宝物 批量培养', 'v1/cultivation', { ownedCount: 6, experience: 100, xianYun: 5, canUpgrade: true, canPromote: false }],
    ['/宝物 分解', 'v1/stock', {
      xianYun: 5, decompositionValues: [],
      items: items.map(({ definition: { id, name, rarity, maxGrade }, grade, owned, duplicates, fragments }) => ({
        definition: { id, name, rarity, maxGrade }, grade, owned, duplicates, fragments
      }))
    }],
    ['/宝物 效果', 'v1/effects', {
      items: items.map(({ definition: { id, name, effectDescription }, currentEffect, owned, attributes, percentAttributes }) => ({
        definition: { id, name, effectDescription }, currentEffect, owned, attributes, percentAttributes
      }))
    }],
    ['/宝物 气运', 'v1/fortune', { fortune: full.fortune }],
    ['/宝物 详情 601', 'v1/detail/601', overview([last])],
    ['/宝物 记录 p2', 'v1/records/2', { records: records.slice(5), page: 2, count: 6 }]
  ] as const) {
    const replies: Array<{ text: string; commands: string[] }> = [];

    for (const payload of [full, projected]) {
      const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, payload));
      const result = view(await app.runHandler(handler, app.events.privateMessage({ text, platform: 'qq-bot' })));

      assert.equal(requests.length, 1);
      assert.equal(requests[0].treasureView, header);
      assert.deepEqual(requests[0].body.arguments, {});
      replies.push({ text: result.text, commands: result.commands });
    }
    assert.deepEqual(replies[0], replies[1], text);
  }
});
