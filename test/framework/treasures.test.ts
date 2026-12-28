import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Router, ResultCode, shutdownLogger } from 'alemonjs';
import { createTestApp, inspectMessage, type TestRunResult } from 'alemonjs/testing';
import handler from '../../src/response/treasures/res';
import weeklyHandler from '../../src/response/activityPoints/weekly/res';
import claimWeeklyHandler from '../../src/response/activityPoints/claimWeekly/res';
import responseRouter, { matchesGameCommand } from '../../src/router';
import { parseTreasureConfirmation, validTreasureConfirmationRef } from '../../src/api/bot/treasures';
import { parseBackendNormalPaymentSettlement } from '../../src/api/bot/sponsor-payment';
import { buildRechargeSuccessContent } from '../../src/response/recharge/paymentView';
import { businessEnvelope, gameFixture } from './fixture';

const previews = new Map<string, ReturnType<typeof inspectMessage>>();
after(async () => {
  const output = process.env.TREASURE_BOT_PREVIEW_OUTPUT;
  if (output) {
    mkdirSync(dirname(output), { recursive: true });
    const sections = [...previews].map(
      ([title, view]) =>
        `## ${title}\n\n${view.text}\n\n按钮均为手动发送（autoEnter:false）：\n\n${view.commands.map(command => `- \`${command}\``).join('\n')}\n`
    );
    writeFileSync(
      output,
      `# 宝物系统 QQ 消息预览\n\n这是离线 createTestApp 运行真实路由、处理器、Hook 与 Format 后的发送节点导出。平台投递和后端响应由夹具模拟，不代表生产 QQ 实机投递。预览文案按服务端 treasure_confirmation.go 当前模板构造；确认短引用仅为测试值。\n\n${sections.join('\n')}`.trimEnd() + '\n',
      'utf8'
    );
  }
  await shutdownLogger();
});
const confirmationRef = 'r1_1_b_mh9of000_0123456789abcdef01234567';
const operationId = 'treasure-original-operation';
const stats = { physicalAttack: 0, magicAttack: 0, physicalDefense: 0, magicDefense: 0, hp: 0 };
const overview = {
  experience: 100,
  xianYun: 5,
  levelCap: 10,
  version: 1,
  decompositionValues: [10,20,40,100,220,500].map((bodyXianYun,index)=>({rarity:index+1,bodyXianYun,fragmentXianYun:bodyXianYun/10})),
  records: [],
  fortune: { score: 1, level: 1, maxLevel: 20, nextThreshold: 3, bonus: { critRate: 1, hitRate: 1, dodgeRate: 1, critDamage: 5 } },
  items: [401, 504, 601, 602, 603, 604].map(id => ({
    definition: {
      id,
      name: ({ 401: '采薇竹篮', 504: '神农鼎', 601: '九天息壤', 602: '玉净瓶', 603: '乾坤鼎', 604: '掌天瓶' } as Record<number, string>)[id],
      rarity: Math.floor(id / 100),
      rarityName: id >= 600 ? '神话' : id >= 500 ? '史诗' : '稀有',
      baseAttributes: stats,
      perLevelAttributes: stats,
      basePercentAttributes: stats,
      effectDescription: id === 504 ? '正常原炉成功失败均可，命中返还本炉整份实际消耗药材' : '测试图鉴条目',
      stageValues: id === 504 ? ['3%', '6%', '10%', '15%'] : ['5%', '10%', '15%', '20%'],
      maxGrade: 24,
      weight: 1
    },
    owned: id === 504,
    grade: id === 504 ? 1 : 0,
    gradeName: id === 504 ? '星尘1' : '',
    level: id === 504 ? 1 : 0,
    fragments: 2,
    duplicates: 1,
    attributes: { ...stats, hp: 600 },
    percentAttributes: { ...stats, hp: 2 },
    currentEffect: id === 504 ? '炼丹时，3%概率返还本炉整份实际消耗药材。' : '5%',
    nextLevelCost: 20,
    promotion: { duplicates: 1, xianYun: 0, requirements: [] },
    canUpgrade: id === 504,
    canPromote: id === 504,
    ...(id === 504 ? {
      upgradePreview: { grade: 1, gradeName: '星尘1阶', level: 2, attributes: { ...stats, hp: 612 }, percentAttributes: { ...stats, hp: 2 } },
      promotionPreview: { grade: 2, gradeName: '星尘2阶', level: 1, attributes: { ...stats, hp: 780 }, percentAttributes: { ...stats, hp: 2 } }
    } : {})
  }))
};
const relics = {
  rulesVersion: 'treasure-v5-priority-20261029',
  serverDate: '2026-10-27',
  balances: { spiritCrystal: 30000, daoCrystal: 108, treasureMaps: 9 },
  freeAvailable: true,
  spiritTenDiscountAvailable: true,
  daoTenDiscountAvailable: true,
  spiritTenCost: 6000,
  daoTenCost: 60,
  totalExplorations: 300,
  milestoneProgress: 0,
  pendingSelections: 1,
  shapeRates: {singleComplete:.12,tenExpectedComplete:1.478500976009402,tenAverageComplete:.1478500976009402},
  pity: [{ rarity: 6, name: '神话', counter: 119, hardPity: 120, nextProbability: 1 }],
  wholeRates: [
    { rarity: 4, name: '稀有', probability: .05, scope: 'all_explorations' },
    { rarity: 5, name: '史诗', probability: .021, scope: 'all_explorations' },
    { rarity: 6, name: '神话', probability: .0118, scope: 'all_explorations' }
  ],
  rules: ['保底分别计数', '随机碎片1-3'],
  records: []
};
const lease = {
  active: true,
  canPurchase:true,
  startDate: '2026-10-01',
  endDate: '2026-10-30',
  remainingDays: 4,
  claimableDays: 2,
  claimableCrystal: 4000,
  maxDays: 180,
  packageId: 27,
  priceAmount: 3000,
  dailyCrystal: 2000,
  immediateDaoCrystal: 300
};
const preview = (kind = 'explore', input: Record<string, unknown> = {}) => {
  const count = Number(input.count ?? 10);
  const amount =
    input.source === 'free' ? 0 : input.source === 'treasure_map' ? count : input.source === 'spirit_crystal' ? (count === 10 ? 10800 : 1200) : count === 1 ? 12 : 108;
  const unit = input.source === 'treasure_map' ? '张藏宝图' : input.source === 'spirit_crystal' ? '灵晶' : '道晶';
  const summaries: Record<string, string[]> = {
    explore: [input.source === 'free' ? '上古遗珍：使用每日免费探索次数1次，获得100点宝物经验；免费探索1次。' : `上古遗珍：消耗${amount}${unit}，获得${count * 100}点宝物经验；附赠${count}次探索。`, '每笔十连至少1次直接完整；完整结果按20／50／120保底，高档满足低档。每300次探索另获神话自选。'],
    decompose: input.allMaxed
      ? ['「神农鼎」12份（每份1碎片）× 22仙蕴＝264仙蕴', '1重复本体折合10份；按份数分解，拆开本体后的剩余碎片保留。', '共获得264仙蕴；主宝物不消耗，分解后不能撤销。']
      : ['消耗「神农鼎」重复本体1件；获得220仙蕴。', '分解不能撤销，主件与气运不降低。'],
    synthesize: ['消耗「掌天瓶」碎片10片，合成1本体；已拥有时计为重复本体。'],
    upgrade: ['「神农鼎」等级1 → 2；消耗宝物经验20。', '升级提升战斗数值，生活特效保持当前品级。'],
    promote: ['「神农鼎」星尘1 → 星尘2；消耗重复本体1、仙蕴0。'],
    'select-mythic': ['消耗累计探索神话自选次数1次，领取「掌天瓶」1本体；允许重复。', '自选不增加探索次数，不重置保底。'],
    claimLease: ['领取已到期收益2日，共4000灵晶。']
  };
  return {
    kind,
    summary: [...summaries[kind], '确认凭据24小时有效；状态变化时请重新预览。网络结果不明时请重试原确认。'],
    confirmationRef,
    expiresAt: '2026-10-28T10:00:00+08:00',
    operationId
  };
};
const receipt = (kind = 'explore', input:Record<string,unknown> = {}) => ({
  kind,
  operationId,
  result: {
    operationId,
    rulesVersion:'treasure-v5-priority-20261029',
    message: kind === 'explore' ? '上古遗珍探索完成' : '原操作已结算',
    count: Number(input.count ?? 10),
    source: input.source ?? 'dao_crystal',
    paidAmount: input.source === 'free' ? 0 : input.source === 'treasure_map' ? Number(input.count) : input.source === 'spirit_crystal' ? 10800 : Number(input.count) === 1 ? 12 : 108,
    experienceGranted: Number(input.count ?? 10)*100,
    rewards: Array.from({length:Number(input.count ?? 10)},(_,index)=>index===0 ? { treasureId: 603, name: '乾坤鼎', rarity: 6, kind: 'body', quantity: 1, newlyOwned: true, pullIndex: index + 1 } : { treasureId:101,name:'锈剑残片',rarity:1,kind:'fragment',quantity:1,newlyOwned:false,pullIndex:index+1 }),
    days: 2,
    spiritCrystal: 4000,
    ...(kind === 'decompose' && input.allMaxed ? { items: [{ treasureId: 504, kind: 'portion', quantity: 12, unitXianYun: 22, xianYun: 264 }], xianYun: 264 } : {})
  }
});
function facts(result: TestRunResult, expectedMessages = 1) {
  assert.equal(result.messages.length, expectedMessages);
  const buttons: Array<Record<string, unknown>> = [];
  const walk = (nodes: unknown[]) => {
    for (const n of nodes) {
      if (!n || typeof n !== 'object') continue;
      const item = n as Record<string, unknown>;
      if (item.type === 'MD.button') buttons.push(item);
      if (Array.isArray(item.value)) walk(item.value);
    }
  };
  for (const message of result.messages) {
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    walk(message.nodes);
  }
  for (const button of buttons) {
    assert.equal((button.options as Record<string, unknown> | undefined)?.autoEnter, false, JSON.stringify(button));
  }
  const view = inspectMessage(result.messages.at(-1)!.nodes);
  assert.ok(view.commands.every(command => [...command].length <= 80));
  assert.ok(!JSON.stringify(result.messages.map(message => message.nodes)).includes('show='));
  return view;
}
async function completeExploration(app: Awaited<ReturnType<typeof gameFixture>>['app'], execution: Promise<TestRunResult>) {
  let completed = false;
  void execution.then(() => { completed = true; }, () => { completed = true; });
  const deadline = performance.now() + 2000;
  while (!completed && app.clock.pending === 0 && performance.now() < deadline) await new Promise<void>(resolve => setImmediate(resolve));
  if (!completed) {
    assert.ok(app.clock.pending > 0, '真实叙事发送后应注册3秒框架计时器');
    await app.clock.advance(3000);
  }
  return execution;
}
async function mount(app: Awaited<ReturnType<typeof gameFixture>>['app']) {
  const router = Router.create({ events: ['message.create', 'private.message.create'] });
  router.use(['宝物', '上古遗珍', '灵脉租契', '确认宝物'], async () => ({ default: handler }));
  await app.mount({ responseRouter: router.define });
}

test('项目正式路由可到达宝物/上古遗珍/租契和确认入口', async t => {
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, r.path.endsWith('/treasures.overview') ? overview : r.path.endsWith('/ancient-relics.overview') ? relics : r.path.endsWith('/spirit-vein.overview') ? lease : receipt()));
  await app.mount({ responseRouter });
  for (const text of ['/宝物', '/上古遗珍', '/灵脉租契', `/确认宝物 ${confirmationRef}`]) {
    assert.ok(app.run(() => matchesGameCommand({ name: 'message.create', MessageText: text })));
    const execution = app.dispatch(app.events.groupMessage({ text, platform: 'qq-bot' }));
    const view = facts(await (text.includes('确认') ? completeExploration(app, execution) : execution), text.includes('确认') ? 2 : 1);
    assert.ok(view.text.includes(text.includes('确认') ? '上古遗珍探索完成' : text.slice(1)));
  }
  assert.equal(requests.length, 4);
});

for (const privateChat of [false, true]) {
  test(`真实宝物处理器展示气运、持有、图鉴和培养 private=${privateChat}`, async t => {
    const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, overview));
    for (const command of ['/宝物', '/宝物 图鉴', '/宝物 气运', '/宝物 详情 504']) {
      const event = privateChat
        ? app.events.privateMessage({ text: command, platform: 'qq-bot' })
        : app.events.groupMessage({ text: command, platform: 'qq-bot' });
      const view = facts(await app.runHandler(handler, event));
      if (privateChat) previews.set(command, view);
      if (command === '/宝物' || command === '/宝物 图鉴') {
        assert.match(view.text, /我的宝物/);
        assert.match(view.text, /神农鼎/);
        assert.match(view.text, /星尘1 · Lv\.1/);
        assert.doesNotMatch(view.text, /鸿蒙气运 1\/20级|未拥有 · 碎片/);
      } else {
        assert.match(view.text, command.includes('详情') ? /神农鼎/ : command.endsWith('气运') ? /鸿蒙气运 · Lv\.1/ : /鸿蒙气运 1\/20级/);
      }
      assert.ok(!view.text.includes('undefined'));
      if (command.includes('详情')) for (const button of ['/宝物 升级 504', '/宝物 升品 504']) assert.ok(view.commands.includes(button));
    }
    assert.equal(requests.length, 4);
    assert.ok(requests.every(r => r.path.endsWith('/treasures.overview')));
  });
  test(`探索主页和概率使用服务端信息 private=${privateChat}`, async t => {
    const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, relics));
    for (const command of ['/上古遗珍', '/上古遗珍 概率', '/上古遗珍 记录']) {
      const event = privateChat
        ? app.events.privateMessage({ text: command, platform: 'qq-bot' })
        : app.events.groupMessage({ text: command, platform: 'qq-bot' });
      const result = await app.runHandler(handler, event);
      const view = facts(result);
      if (privateChat) previews.set(command, view);
      if (command.endsWith('概率')) {
        assert.match(view.text, /综合概率/);
        const rows = ['稀有 综合概率 5%', '史诗 综合概率 2.1%', '神话 综合概率 1.18%'];
        for (const row of rows) assert.ok(view.text.includes(row), row);
        assert.equal(view.text.match(/ 综合概率 /g)?.length, rows.length);
        assert.doesNotMatch(view.text, /普通|优秀|精良|完整|形态|保底|下一次|下一概率|直接完整率|期望|子探索|直出|累计探索|本轮|神话自选|每300|随机碎片|119\/120|12%/);
        assert.deepEqual(view.commands, ['/上古遗珍', '/宝物', '/我', '/属性面板', '/查看主线', '/我的活动', '/商店']);
        assert.doesNotMatch(JSON.stringify(result.messages.map(message => message.nodes)), /"show"\s*:/);
      } else if (command.endsWith('记录')) assert.match(view.text, /暂无探索记录/);
      else {
        assert.match(view.text, /> 灵晶 30,000 · 道晶 108 · 藏宝图 9张/);
        assert.ok(view.commands.includes('/上古遗珍 免费探索'));
        assert.ok(view.commands.includes('/上古遗珍 十连探索 道晶 费用 60'));
        assert.ok(view.commands.includes('/上古遗珍 探索 道晶 费用 12'));
      }
    }
    assert.equal(requests.length, 3);
  });
}

for (const [used, pendingSelections] of [[false, 1], [true, 0], [true, 2]] as const) {
  test(`探索主面板按新版分组顺序展示，已使用=${used}，自选=${pendingSelections}`, async t => {
    const sample = pendingSelections === 2;
    const balances = sample ? { spiritCrystal: 220917, daoCrystal: 4268, treasureMaps: 4 } : relics.balances;
    const data = {
      ...relics, balances, freeAvailable: !used, spiritTenDiscountAvailable: !used, daoTenDiscountAvailable: !used,
      spiritTenCost: used ? 12000 : 6000, daoTenCost: used ? 108 : 60, pendingSelections,
      ...(sample ? { rulesVersion: 'treasure-v10-exploration-pity-20261029', milestoneProgress: 169, totalExplorations: 769 } : {})
    };
    const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, data));
    const result = await app.runHandler(handler, app.events.privateMessage({ text: '/上古遗珍', platform: 'qq-bot' }));
    const view = facts(result);
    const nodes = result.messages[0].nodes.flatMap(node => node.type === 'Markdown' ? node.value : []);
    const footer = nodes.filter(node => node.type === 'MD.button').filter(node => node.options?.data && [
      '/宝物', '/上古遗珍 图鉴', '/上古遗珍 秘宝商人', '/日常活跃', '/充值 日礼包'
    ].includes(node.options.data));
    assert.deepEqual(footer.map(node => node.options?.data), [
      '/宝物', '/上古遗珍 图鉴', '/上古遗珍 秘宝商人', '/日常活跃', '/充值 日礼包'
    ]);
    assert.ok(footer.every(node => node.options?.autoEnter === false));
    const positions = footer.map(button => nodes.indexOf(button));
    for (const index of [0, 2, 3]) {
      assert.ok(!nodes.slice(positions[index] + 1, positions[index + 1]).some(node => node.type === 'MD.newline'));
    }
    assert.ok(nodes.slice(positions[1] + 1, positions[2]).some(node => node.type === 'MD.newline'));
    const quotes = nodes.filter(node => node.type === 'MD.blockquote');
    assert.ok(Array.isArray(quotes[0]?.value));
    const status = inspectMessage([{ type: 'Markdown', value: quotes[0].value }]);
    assert.ok(positions[0] > nodes.indexOf(quotes.at(-1)!));
    assert.ok(nodes.indexOf(quotes[0]) < nodes.findIndex(node => node.type === 'MD.text' && String(node.value).startsWith('灵晶探索')));
    assert.deepEqual(status.commands, ['/上古遗珍 概率', '/上古遗珍 记录']);
    assert.match(status.text, /说明：(单发整品概率|非保底基础整品概率)12%，十连至少出一个整品/);
    assert.ok(status.text.includes(`进度：神话自选 ${data.milestoneProgress}/300`));
    assert.deepEqual(quotes[0].value[0], { type: 'MD.bold', value: sample ? '灵晶 220,917 · 道晶 4,268 · 藏宝图 4张' : '灵晶 30,000 · 道晶 108 · 藏宝图 9张' });
    assert.equal(status.text.includes('待领取：神话自选'), pendingSelections > 0);
    assert.doesNotMatch(status.text, /状态：每日免费探索|物品：/);
    const topActions = nodes.slice(nodes.indexOf(quotes[0]) + 1, nodes.indexOf(quotes[1])).filter(node => node.type === 'MD.button');

    assert.deepEqual(topActions.map(node => node.options?.data), [...(pendingSelections ? ['/上古遗珍 自选'] : []), '/上古遗珍 免费探索']);
    assert.ok(topActions.every(node => node.options?.autoEnter === false && !Object.hasOwn(node.options ?? {}, 'show')));
    assert.equal(topActions.at(-1)?.value, '‹每日免费›');
    assert.match(view.text, used ? /灵晶探索 · 今日首十连半价已使用/ : /灵晶探索 · 每日首次十连半价/);
    for (const [name, single, ten] of [['灵晶', 1200, used ? 12000 : 6000], ['道晶', 12, used ? 108 : 60], ['藏宝图', 1, 10]] as const) {
      assert.ok(nodes.some(node => node.type === 'MD.text' && String(node.value).startsWith(`${name}探索`)));
      const block = quotes.find(node => node.type === 'MD.blockquote' && JSON.stringify(node.value).includes(`/上古遗珍 探索 ${name}`));
      assert.ok(block?.type === 'MD.blockquote' && Array.isArray(block.value));
      assert.ok(!JSON.stringify(block.value).includes(`${name}探索`));
      for (const [command, label, cost] of [['探索', '单次探索', single], ['十连探索', '十连探索', ten]] as const) {
        const index = block.value.findIndex(node => node.type === 'MD.button' && node.options?.data === `/上古遗珍 ${command} ${name} 费用 ${cost}`);
        assert.ok(index >= 0);
        const button = block.value[index];
        assert.ok(button.type === 'MD.button');
        assert.equal(button.value, `‹${label}›`);
        if (command === '探索') assert.equal(index, 0);
        else assert.equal(block.value[index - 1].type, 'MD.newline');
        const costNode = block.value[index + 1];
        assert.ok(costNode.type === 'MD.text');
        assert.equal(costNode.value, ` 消耗${cost}${name}`);
      }
    }
    assert.ok(!view.commands.includes('/上古遗珍'));
    assert.ok(!view.commands.includes('/充值 灵脉租契'));
    assert.equal(requests.length, 1);
    if (sample) previews.set('/上古遗珍（新版首页）', view);
  });
}

for (const poolVersion of [undefined, 'treasure-36-v2', 'treasure-36-maxed-v3']) {
  test(`仅新探索池简明提示满品宝物概率降低：${poolVersion ?? 'legacy'}`, async t => {
    const data = {
      ...relics,
      poolVersion,
      rulesVersion: 'treasure-v10-exploration-pity-20261029',
      pity: [4, 5, 6].map((rarity, index) => ({ rarity, name: ['稀有', '史诗', '神话'][index], counter: 0, hardPity: [20, 50, 120][index], nextProbability: 0.1, scope: 'actual_exploration' })),
      wholeRates: relics.wholeRates.map(rate => ({ ...rate, tenProbability: rate.probability, scope: 'all_explorations_by_mode' }))
    };
    const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, data));
    const result = await app.runHandler(handler, app.events.privateMessage({ text: '/上古遗珍 概率', platform: 'qq-bot' }));
    const view = facts(result);
    const supported = poolVersion === 'treasure-36-maxed-v3';
    assert.equal(view.text.includes('已满品宝物的抽取概率大幅降低'), supported);
    assert.ok(!view.text.includes('已满品宝物的抽取概率大幅降低。'));
    assert.doesNotMatch(view.text, /随机权重降低90%|相对权重|未满品10、满品1|同档选名/);
    if (supported) {
      const intro = ['综合概率', '非保底基础整品概率12%', '十连至少一件整品', '已满品宝物的抽取概率大幅降低', '保底按实际探索累计'].join('\n');
      assert.ok(view.text.includes(intro + '\n\n'), JSON.stringify(view.text));
      const ordinaryText = (value: unknown): string => {
        if (!value || typeof value !== 'object') return '';
        const node = value as { type?: string; value?: unknown };
        if (node.type === 'MD.blockquote') return '';
        if (node.type === 'MD.newline') return '\n';
        if (Array.isArray(node.value)) return node.value.map(ordinaryText).join('');
        return typeof node.value === 'string' ? node.value : '';
      };
      assert.ok(result.messages[0].nodes.map(ordinaryText).join('').includes(intro + '\n\n'), '五行前言应为连续普通正文，其后空行再展示稀有度块');
    }
    assert.equal(requests.length, 1);
    assert.ok(requests.every(request => request.path.endsWith('/ancient-relics.overview')));
  });
}

test('探索空确认正文不生成可执行确认按钮', async t => {
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, { ...preview('explore', { source: 'dao_crystal', count: 1 }), summary: [] }));
  const view = facts(await app.runHandler(handler, app.events.privateMessage({ text: '/上古遗珍 探索 道晶', platform: 'qq-bot' })));
  assert.ok(!view.commands.some(command => command.startsWith('/确认宝物 ')));
  assert.equal(requests.length, 1);
});

test('只有未满品宝物有余量时也能预览本档与全部分解', async t => {
  const data = structuredClone(overview);
  Object.assign(data.items[1], { grade: 23, duplicates: 3, fragments: 2, autoDecomposePortions: 2 });
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  const view = facts(await app.runHandler(handler, app.events.privateMessage({ text: '/宝物 分解 品质 5', platform: 'qq-bot' })));
  assert.match(view.text, /一键分解余量 2份/);
  assert.ok(view.commands.includes('/宝物 一键分解 品质 5 d5p1'));
  assert.ok(view.commands.includes('/宝物 一键分解 d5p1'));
});

test('分解说明准确告知满品一键包含重复本体与碎片', async t => {
  const data = structuredClone(overview);
  const maxed = data.items.find(item => item.definition.id === 504)!;
  maxed.grade = maxed.definition.maxGrade;
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  const view = facts(await app.runHandler(handler, app.events.privateMessage({ text: '/宝物 分解', platform: 'qq-bot' })));
  assert.match(view.text, /预留每件宝物升至满品所需的材料，只分解多余本体和碎片/);
  assert.doesNotMatch(view.text, /不处理碎片/);
  assert.ok(view.commands.some(command => command.startsWith('/宝物 一键分解 d')));
  assert.equal(requests.length, 1);
});

for (const [command, kind, input] of [
  ['/上古遗珍 免费探索', 'explore', { source: 'free', count: 1 }],
  ['/上古遗珍 探索 道晶 费用 12', 'explore', { source: 'dao_crystal', count: 1, quotedExploreCost: 12 }],
  ['/上古遗珍 十连探索 道晶 费用 108', 'explore', { source: 'dao_crystal', count: 10, quotedExploreCost: 108 }],
  ['/上古遗珍 探索 藏宝图', 'explore', { source: 'treasure_map', count: 1 }],
  ['/上古遗珍 十连探索 灵晶', 'explore', { source: 'spirit_crystal', count: 10 }],
  ['/宝物 升级 504', 'upgrade', { treasureId: 504 }],
  ['/宝物 升品 504', 'promote', { treasureId: 504 }],
  ['/宝物 分解 本体 504 1', 'decompose', { items: [{treasureId:504,kind:'body',quantity:1}] }],
  ['/宝物 分解 碎片 604 2', 'decompose', { items: [{treasureId:604,kind:'fragment',quantity:2}] }],
  ['/宝物 分解 份数 401 7', 'decompose', { items: [{treasureId:401,kind:'portion',quantity:7}] }],
  ['/宝物 一键分解', 'decompose', { allMaxed:true }],
  ['/上古遗珍 自选 604', 'select-mythic', { treasureId: 604 }],
  ['/灵脉租契 领取', 'claimLease', {}]
] as const) {
  test(`${kind === 'explore' ? '免费和藏宝图直办，旧版晶石预览保留确认' : '真实按钮预览到确认与重复回执'} ${command}`, async t => {
    const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, r.path.endsWith('/treasures.preview') ? preview(kind, input) : receipt(kind,input)));
    await mount(app);
    const event = app.events.privateMessage({ text: command, platform: 'qq-bot' });
    if (kind === 'explore') {
      const direct = input.source === 'free' || input.source === 'treasure_map';
      const confirmEvent=app.events.privateMessage({text:'/确认宝物 '+confirmationRef,platform:'qq-bot'});
      for (let i = 0; i < 2; i++) {
        if(!direct){
          const plan=facts(await app.runHandler(handler,event));
          assert.equal(requests.length,i*2+1);
          assert.ok(plan.commands.includes('/确认宝物 '+confirmationRef));
        }
        const result = await completeExploration(app, app.runHandler(handler, direct?event:confirmEvent));
        const done = facts(result, 2);
        assert.match(done.text, /上古遗珍探索完成/);
        assert.match(done.text, /乾坤鼎/);
        assert.doesNotMatch(done.text, /上古遗珍探索确认/);
        assert.ok(!done.commands.some(item => item.startsWith('/确认宝物 ')));
        if (command.includes('十连探索 道晶')) {
          previews.set('十连探索叙事消息（先发送）', inspectMessage(result.messages[0].nodes));
          previews.set('十连探索成功回执（3秒后发送）', done);
        }
      }
      assert.equal(requests.length, 4);
      for (const index of [0, 2]) {
        const [plan, settle] = requests.slice(index, index + 2);
        assert.ok(plan.path.endsWith('/treasures.preview'));
        assert.ok(settle.path.endsWith('/treasures.confirm'));
        assert.deepEqual(plan.body.arguments, { kind, ...input });
        assert.deepEqual(settle.body.arguments, { confirmationRef });
        assert.ok(plan.idempotencyKey);
        assert.ok(settle.idempotencyKey);
        assert.notEqual(plan.idempotencyKey, settle.idempotencyKey);
      }
      assert.equal(requests[0].idempotencyKey, requests[2].idempotencyKey);
      assert.equal(requests[1].idempotencyKey, requests[3].idempotencyKey);
      return;
    }
    const initial = facts(await app.dispatch(event));
    if(kind==='claimLease'){
      assert.equal(requests.length,2);
      assert.deepEqual(requests[1].body.arguments,{confirmationRef});
      assert.ok(!initial.commands.some(c=>c.startsWith('/确认宝物 ')));
      assert.match(initial.text,/4000|领取成功|领取完成|回执/);
      return;
    }
    const confirm = initial.commands.find(c => c.startsWith('/确认宝物 '));
    assert.equal(confirm, `/确认宝物 ${confirmationRef}`);
    previews.set(`${command}（确认预览）`, initial);
    if (command === '/宝物 一键分解') assert.match(initial.text, /12份（每份1碎片）× 22仙蕴＝264仙蕴/);
    assert.match(initial.text, /24小时有效/);
    assert.match(initial.text, /有效至/);
    if (kind === 'select-mythic') {
      assert.match(initial.text, /^神话自选确认/);
      assert.ok(initial.commands.includes('/上古遗珍 自选'));
    } else if (kind === 'upgrade' || kind === 'promote') {
      assert.ok(initial.commands.includes('/宝物 详情 504'));
    } else if (kind === 'decompose') {
      assert.ok(initial.commands.includes('/宝物 分解'));
    }
    if (command.startsWith('/宝物')) assert.ok(!initial.commands.includes('/充值 灵脉租契'));
    assert.deepEqual(requests[0].body.arguments, { kind, ...input, ...(kind === 'promote' ? { includePromotionBlock: true } : {}), ...(kind === 'upgrade' ? { includeUpgradeBlock: true } : {}) });
    if (kind === 'promote') {
      assert.match(initial.text, /升品完成后无法撤销/);
    }
    for (let i = 0; i < 2; i++) {
      const done = facts(await app.dispatch(app.events.privateMessage({ text: confirm!, platform: 'qq-bot' })));
      assert.match(done.text, /原操作已结算/);
      if (kind === 'select-mythic') assert.match(done.text, /^神话自选领取完成/);
    }
    assert.equal(requests.length, 3);
    for (const request of requests.slice(1)) {
      assert.equal(request.path, '/api/v2/robot/business/treasures.confirm');
      assert.deepEqual(request.body.arguments, { confirmationRef });
      assert.ok(request.idempotencyKey);
    }
  });
}
test('确认后结算响应不明时使用原探索引用恢复', async t => {
  const input = { source: 'dao_crystal', count: 1, quotedExploreCost: 12 };
  let fail = true;
  const { app, requests } = await gameFixture(t, request => {
    if (request.path.endsWith('/treasures.preview')) return businessEnvelope(request.bid, preview('explore', input));
    if (fail) throw new Error('simulate committed but lost response');
    return businessEnvelope(request.bid, receipt('explore', input));
  });
  await mount(app);
  const plan = facts(await app.dispatch(app.events.privateMessage({ text: '/上古遗珍 探索 道晶 费用 12', platform: 'qq-bot' })));
  assert.ok(plan.commands.includes('/确认宝物 '+confirmationRef));
  const first=facts(await app.dispatch(app.events.privateMessage({ text:'/确认宝物 '+confirmationRef, platform:'qq-bot' })));
  assert.match(first.text, /操作结果尚未获完整确认/);
  assert.ok(first.commands.includes(`/确认宝物 ${confirmationRef}`));
  fail = false;
  const result = await completeExploration(app, app.dispatch(app.events.privateMessage({ text: `/确认宝物 ${confirmationRef}`, platform: 'qq-bot' })));
  assert.match(facts(result, 2).text, /上古遗珍探索完成/);
  assert.deepEqual(requests.map(r => r.body.arguments), [{ kind: 'explore', ...input }, { confirmationRef }, { confirmationRef }]);
});
test('未知结算结果用同一服务端短引用核对重试', async t => {
  let fail = true;
  const { app, requests } = await gameFixture(t, r => {
    if (fail) throw new Error('simulate committed but lost response');
    return businessEnvelope(r.bid, receipt());
  });
  await mount(app);
  const unknown = facts(await app.dispatch(app.events.groupMessage({ text: `/确认宝物 ${confirmationRef}`, platform: 'qq-bot' })));
  assert.match(unknown.text, /操作结果尚未获完整确认/);
  previews.set('未知结果恢复', unknown);
  const retry = unknown.commands.find(c => c.startsWith('/确认宝物 '));
  assert.equal(retry, `/确认宝物 ${confirmationRef}`);
  fail = false;
  assert.match(facts(await completeExploration(app, app.dispatch(app.events.groupMessage({ text: retry!, platform: 'qq-bot' }))), 2).text, /上古遗珍探索完成/);
  assert.deepEqual(
    requests.map(r => r.body.arguments),
    [{ confirmationRef }, { confirmationRef }]
  );
});
test('灵脉租契复用充值订单入口，过期仍能领已产生收益', async t => {
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, { ...lease, active: false, remainingDays: 0 }));
  const view = facts(await app.runHandler(handler, app.events.privateMessage({ text: '/灵脉租契', platform: 'qq-bot' })));
  previews.set('灵脉租契（已过期但仍有已产生收益）', view);
  assert.match(view.text, /当前未生效/);
  assert.match(view.text, /4000灵晶/);
  assert.ok(view.commands.includes('/一键日常'));
  assert.ok(view.commands.includes('/灵脉租契 领取'));
  assert.ok(view.commands.includes('/充值购买 27'));
  assert.equal(requests.length, 1);
  assert.ok(requests[0].path.endsWith('/spirit-vein.overview'));
});
for (const command of [
  '/宝物 升品 604 extra',
  '/宝物 升级 9007199254740993',
  '/上古遗珍 十连探索',
  '/上古遗珍 自选 504',
  `/确认宝物 ${confirmationRef.slice(0, -1)}`,
  `/确认宝物 ${confirmationRef} extra`,
  `/确认宝物 ${'x'.repeat(100)}`,
  `/确认宝物 ${confirmationRef.replace('_b_', '_a_')}`
]) {
  test(`无效或截断指令不提交 ${command}`, async t => {
    const { app, requests } = await gameFixture(t, () => {
      throw new Error('must not call');
    });
    const view = facts(await app.runHandler(handler, app.events.groupMessage({ text: command, platform: 'qq-bot' })));
    assert.match(view.text, /参数错误|凭据不完整/);
    assert.equal(requests.length, 0);
  });
}
test('最大合法UID/时间戳短引用完整指令低于80字符，超长不截断', () => {
  const maxRef = `r1_3w5e11264sgsf_b_3w5e11264sgsf_${'f'.repeat(24)}`;
  assert.ok(validTreasureConfirmationRef(maxRef));
  assert.ok([...`/确认宝物 ${maxRef}`].length <= 80);
  assert.ok(Buffer.byteLength(`/确认宝物 ${maxRef}`, 'utf8') > [...`/确认宝物 ${maxRef}`].length);
  assert.ok(!validTreasureConfirmationRef(`${maxRef}x`));
  assert.throws(() => parseTreasureConfirmation({ ...preview(), confirmationRef: `r1_${'x'.repeat(60)}_b_1_${'f'.repeat(24)}` }));
});
for (const error of ['确认引用不属于当前玩家', '预览已过期，请重新预览', '宝物状态已变化，请重新预览']) {
  test(`越权/过期/状态变化只展示业务拒绝 ${error}`, async t => {
    const { app, requests } = await gameFixture(t, () => ({ code: 'TREASURE_STATE_CHANGED', message: error }), 409);
    const view = facts(await app.runHandler(handler, app.events.privateMessage({ text: `/确认宝物 ${confirmationRef}`, platform: 'qq-bot' })));
    assert.match(view.text, new RegExp(error));
    assert.ok(!view.commands.some(c => c.startsWith('/确认宝物 ')));
    assert.equal(requests.length, 1);
  });
}
test('支付成功回执展示本订单租契快照，旧订单保持兼容', t => {
  const app = createTestApp();
  t.after(() => app.dispose());
  const data = {
    orderNo: 'N-test',
    packageRewards: { spiritMilk: 300, spiritStone: 0, spiritCrystal: 0, items: [], equipments: [], skills: [] },
    bonusSpiritMilk: 0,
    vipUpgrade: null,
    newcomerDayGranted: null,
    monthCardExtended: false,
    seclusionPassActivated: false
  };
  assert.equal(parseBackendNormalPaymentSettlement(data).spiritVein, undefined);
  const parsed = parseBackendNormalPaymentSettlement({ ...data, spiritVein: { days: 30, dailyCrystal: 2000, startDate: '2026-10-27', endDate: '2026-11-25' } });
  const view = inspectMessage([{ type: 'Markdown', value: app.run(()=>buildRechargeSuccessContent(parsed)).value.value }]);
  assert.match(view.text, /道晶 \+300/);
  assert.match(view.text, /延长 30收益日，每日 2000灵晶/);
  assert.ok(view.commands.includes('/我的权益 灵脉租契'));
  assert.throws(() => parseBackendNormalPaymentSettlement({ ...data, spiritVein: { days: 30, dailyCrystal: '2000', startDate: 'x', endDate: 'x' } }));
});

test('日礼包默认单档展示，未决订单保留且不能再次购买', async t => {
  const data={serverDate:'2026-10-27',unresolvedOrderNo:'N-pending',quotas:[{sku:'small',limit:3,successful:1,pending:0,remaining:2}],products:[
    {sku:'small',name:'1元礼包',packageId:31,priceAmount:100,limit:3,remaining:2,available:true,unavailableReason:'',label:'超值300%',rewardParts:[{kind:'fragment',name:'随机稀有碎片',quantity:2,independentRolls:1,perRoll:2}]},
    {sku:'all',name:'全包',packageId:34,priceAmount:3000,limit:1,remaining:0,available:false,unavailableReason:'当前有待核对订单',label:'全包优惠',rewardParts:[]}
  ]};
  for(const product of data.products) Object.assign(product,{promotionTexts:['不参加首充返利','不参加新人返利','不参加限时累计返利','不参加周返利','实付计充值及VIP']});
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,data));
  const view=facts(await app.runHandler(handler,app.events.privateMessage({text:'/上古遗珍 礼包',platform:'qq-bot'})));
  assert.ok(!view.commands.includes('/充值购买 31'));assert.ok(!view.commands.includes('/充值购买 34'));assert.match(view.text,/每日限购2\/3/);assert.match(view.text,/N-pending/);assert.ok(view.commands.includes('/充值 日礼包 30元全包'));assert.equal(requests[0].path,'/api/v2/robot/business/treasures.daily-packs');previews.set('每日礼包与共享配额',view);
});
for (const privateChat of [false, true]) {
  test(`周常五档原奖励与藏宝图同列且不重复 private=${privateChat}`, async t => {
    // 仅为离线展示夹具门槛；产品积分门槛由服务端数据库提供。
    const thresholds = [10, 20, 40, 60, 80];
    const mapQuantities = [2, 3, 5, 5, 5];
    const weekly = {
      rewardType: 'weekly', cyclePeriod: '2026-10-26', currentPoints: 80, taskRewardsCanClaim: false, tasks: [],
      rewards: thresholds.flatMap((requiredPoints, index) => ['灵石', '灵肥'].map((name, rewardIndex) => ({
        requiredPoints, name, category: 'item', currencyCode: '', itemId: rewardIndex + 1, quantity: rewardIndex ? 1 : 10,
        claimed: false, canClaim: true, treasureMapQuantity: mapQuantities[index], treasureMapGranted: false,
        treasureMapClaimable: true, treasureMapBackfillOnly: false
      })))
    };
    const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, weekly));
    const event = privateChat
      ? app.events.privateMessage({ text: '/周常活跃', platform: 'qq-bot' })
      : app.events.groupMessage({ text: '/周常活跃', platform: 'qq-bot' });
    const result = await app.runHandler(weeklyHandler, event);
    const view = facts(result);

    for (const [index, points] of thresholds.entries()) {
      assert.ok(view.text.includes(`🎁 ${points}点：灵石 ×10、灵肥 ×1、藏宝图 ×${mapQuantities[index]}`));
      assert.equal(view.commands.filter(command => command === `/领取周常活跃奖励 ${points}`).length, 0);
    }
    assert.equal(view.text.match(/点：/g)?.length, 5);
    assert.equal(view.text.match(/藏宝图 ×/g)?.length, 5);
    assert.doesNotMatch(view.text, /额外藏宝图|原档达标领取后到账|可补领/);
    assert.equal(view.commands.filter(c => c === '/一键日常').length, 1);
    assert.ok(view.commands.includes('/一键领取周常活跃奖励'));
    assert.doesNotMatch(JSON.stringify(result.messages.map(message => message.nodes)), /"show"\s*:/);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].path, '/api/v2/robot/business/activity-points.weekly');
    if (privateChat) previews.set('周常活跃（藏宝图已并入原奖励；积分为离线示例）', view);
  });
}

test('已领原周活宝箱能补图，多行原奖励保留且图与按钮各只展示一次',async t=>{
  const weekly={rewardType:'weekly',cyclePeriod:'2026-10-26',currentPoints:10,taskRewardsCanClaim:false,tasks:[],rewards:['灵石','灵肥'].map((name,index)=>({requiredPoints:10,name,category:'item',currencyCode:'',itemId:index+1,quantity:index?1:10,claimed:true,canClaim:false,treasureMapQuantity:2,treasureMapGranted:false,treasureMapClaimable:true,treasureMapBackfillOnly:true}))};
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,r.path.endsWith('activity-points.weekly')?weekly:{userName:'道友',requiredPoints:10,issued:[{type:'item',name:'藏宝图',amount:2}],treasureMapBackfillOnly:true}));
  const view=facts(await app.runHandler(weeklyHandler,app.events.privateMessage({text:'/周常活跃',platform:'qq-bot'})));
  assert.match(view.text,/【可补领藏宝图】 10点：灵石 ×10、灵肥 ×1、藏宝图 ×2/);assert.equal(view.text.match(/藏宝图 ×2/g)?.length,1);assert.doesNotMatch(view.text,/额外藏宝图/);assert.equal(view.commands.filter(c=>c==='/领取周常活跃奖励 10').length,0);
  assert.equal(view.commands.filter(c=>c==='/一键日常').length,1);
  assert.ok(view.commands.includes('/一键领取周常活跃奖励'));
  const done=facts(await app.runHandler(claimWeeklyHandler,app.events.privateMessage({text:'/领取周常活跃奖励 10',platform:'qq-bot'})));
  assert.match(done.text,/补领藏宝图成功，原宝箱奖励不重复发放/);assert.match(done.text,/藏宝图×2/);assert.doesNotMatch(done.text,/灵石×10/);assert.equal(requests[1].path,'/api/v2/robot/business/activity-points.claim-weekly');previews.set('周活藏宝图补领',view);
});
test('200回执串单时确认结果继续保留原引用，旧手动合成按钮不再提交',async t=>{
 const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,{...receipt(),operationId:'other-operation'}));
 const view=facts(await app.runHandler(handler,app.events.privateMessage({text:`/确认宝物 ${confirmationRef}`,platform:'qq-bot'})));
 assert.match(view.text,/结果尚未获完整确认/);assert.ok(view.commands.includes(`/确认宝物 ${confirmationRef}`));
 const auto=facts(await app.runHandler(handler,app.events.privateMessage({text:'/宝物 合成 604',platform:'qq-bot'})));assert.match(auto.text,/满10枚自动合成/);assert.equal(requests.length,1);
});
test('每日礼包成功回执不把固定货币与特殊赠片重复展示',t=>{
 const app=createTestApp();t.after(()=>app.dispose());
 const parsed=parseBackendNormalPaymentSettlement({orderNo:'N-pack',packageRewards:{spiritMilk:10,spiritStone:0,spiritCrystal:1500,items:[],equipments:[],skills:[]},bonusSpiritMilk:0,vipUpgrade:null,newcomerDayGranted:null,monthCardExtended:false,seclusionPassActivated:false,dailyTreasurePack:{sku:'small',businessDate:'2026-10-27',treasureMaps:0,fragments:[{treasureId:401,name:'采薇竹篮',rarity:4,quantity:2}]}});
 const view=inspectMessage([{type:'Markdown',value:app.run(()=>buildRechargeSuccessContent(parsed)).value.value}]);assert.equal(view.text.match(/道晶 \+10/g)?.length,1);assert.equal(view.text.match(/灵晶 \+1500/g)?.length,1);assert.match(view.text,/采薇竹篮碎片 ×2/);
});
test('碎片9+2自动合成1余1并激活，回执不冒充直接完整出货',async t=>{
 const result=receipt('explore',{source:'free',count:1});result.result.rewards=[{treasureId:603,name:'乾坤鼎',rarity:6,kind:'fragment',quantity:2,newlyOwned:true,pullIndex:1,autoSynthesized:1,fragmentsRemaining:1} as typeof result.result.rewards[number]];
 const {app}=await gameFixture(t,r=>businessEnvelope(r.bid,result));const view=facts(await completeExploration(app,app.runHandler(handler,app.events.privateMessage({text:`/确认宝物 ${confirmationRef}`,platform:'qq-bot'}))),2);
 assert.match(view.text,/乾坤鼎 · 碎片 ×2 · 已激活/);assert.match(view.text,/自动合成1本体，余片1/);assert.doesNotMatch(view.text,/直接完整本体/);previews.set('碎片自动合成与首次激活',view);
});
test('一次探索结算展示历史库存合成的全部本体', async t => {
  const input = { source: 'free', count: 1 };
  const result = receipt('explore', input);
  result.result.rewards = [{
    treasureId: 603,
    name: '乾坤鼎',
    rarity: 6,
    kind: 'fragment',
    quantity: 2,
    newlyOwned: true,
    pullIndex: 1,
    autoSynthesized: 2,
    fragmentsRemaining: 1
  } as typeof result.result.rewards[number]];
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, r.path.endsWith('/treasures.preview') ? preview('explore', input) : result));
  const event = app.events.privateMessage({ text: '/上古遗珍 免费探索', platform: 'qq-bot' });
  const view = facts(await completeExploration(app, app.runHandler(handler, event)), 2);

  assert.match(view.text, /乾坤鼎 · 碎片 ×2 · 已激活/);
  assert.match(view.text, /自动合成2本体，余片1/);
});
test('租契未来额度含预留不足30日时隐藏新购买，但已产生收益仍可领',async t=>{
 const {app}=await gameFixture(t,r=>businessEnvelope(r.bid,{...lease,canPurchase:false,remainingDays:170,futureDays:169,reservedDays:0,purchaseUnavailableReason:'未来收益日剩余额度不足30日'}));
 const view=facts(await app.runHandler(handler,app.events.privateMessage({text:'/灵脉租契',platform:'qq-bot'})));assert.match(view.text,/未来收益日剩余额度不足30日/);assert.ok(!view.commands.includes('/充值购买 27'));assert.ok(view.commands.includes('/灵脉租契 领取'));
});
for (const mode of ['extra-reward','wrong-xp','unknown-version'] as const) test(`v3异常回执${mode}保留原引用`,async t=>{
 const data=receipt('explore',{source:'free',count:1});data.result.rulesVersion='treasure-v3-complete-20261027';if(mode==='extra-reward')data.result.rewards.push({...data.result.rewards[0]});if(mode==='wrong-xp')data.result.experienceGranted=0;if(mode==='unknown-version')data.result.rulesVersion='treasure-future-unknown';
 const {app}=await gameFixture(t,r=>businessEnvelope(r.bid,data));const view=facts(await app.runHandler(handler,app.events.privateMessage({text:`/确认宝物 ${confirmationRef}`,platform:'qq-bot'})));
 assert.match(view.text,/结果尚未获完整确认/);assert.ok(view.commands.includes(`/确认宝物 ${confirmationRef}`));
});
for (const version of ['treasure-v4-independent-20261029', 'treasure-v5-priority-20261029']) for (const mode of ['valid', 'extra-reward', 'wrong-xp'] as const) test(`${version} ${mode} 校验原始结算`, async t => {
 const data=receipt('explore',{source:'free',count:1});data.result.rulesVersion=version;
 if(mode==='extra-reward')data.result.rewards.push({...data.result.rewards[0]});
 if(mode==='wrong-xp')data.result.experienceGranted=0;
 const {app}=await gameFixture(t, r=>businessEnvelope(r.bid,data));
 const run=app.runHandler(handler,app.events.privateMessage({text:`/确认宝物 ${confirmationRef}`,platform:'qq-bot'}));
 const view=facts(mode==='valid' ? await completeExploration(app,run) : await run, mode==='valid' ? 2 : 1);
 if(mode==='valid') { assert.match(view.text,/上古遗珍探索完成/); assert.ok(!view.commands.includes(`/确认宝物 ${confirmationRef}`)); }
 else { assert.match(view.text,/结果尚未获完整确认/); assert.ok(view.commands.includes(`/确认宝物 ${confirmationRef}`)); }
});
for(const rulesVersion of ['treasure-v1-20261027','treasure-v2-20261027-first-drop'])test(`旧版${rulesVersion}藏宝图0经验多奖励回执继续恢复`,async t=>{
 const data=receipt('explore',{source:'treasure_map',count:1});data.result.rulesVersion=rulesVersion;data.result.experienceGranted=0;data.result.rewards.push({...data.result.rewards[0],treasureId:401,name:'采薇竹篮',rarity:4});
 const {app}=await gameFixture(t,r=>businessEnvelope(r.bid,data));const view=facts(await completeExploration(app,app.runHandler(handler,app.events.privateMessage({text:`/确认宝物 ${confirmationRef}`,platform:'qq-bot'}))),2);
 assert.match(view.text,/上古遗珍探索完成/);assert.match(view.text,/宝物经验 \+0/);assert.ok(!view.commands.some(command=>command.startsWith('/确认宝物 ')));
});

for (const [source, label, count] of [['spirit_crystal', '灵晶', 1], ['dao_crystal', '道晶', 10]] as const) {
  for (const shouldConfirm of [false, true]) {
    test(`上古遗珍按服务端整笔费用阈值决定确认 ${label} ×${count} ${shouldConfirm}`, async t => {
      const input = { source, count };
      const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, r.path.endsWith('/treasures.preview')
        ? { ...preview('explore', input), shouldConfirm }
        : receipt('explore', input)));
      const text = '/上古遗珍 ' + (count === 1 ? '探索 ' : '十连探索 ') + label;
      const run = app.runHandler(handler, app.events.privateMessage({ text, platform: 'qq-bot' }));
      if (shouldConfirm) {
        const view = facts(await run);
        assert.ok(view.commands.includes('/确认宝物 ' + confirmationRef));
        assert.equal(requests.length, 1);
      } else {
        const view = facts(await completeExploration(app, run), 2);
        assert.match(view.text, /上古遗珍探索完成/);
        assert.equal(requests.length, 2);
        assert.deepEqual(requests[1].body.arguments, { confirmationRef });
      }
    });
  }
}
