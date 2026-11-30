import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createResult, ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage, type TestRunResult } from 'alemonjs/testing';
import handler from '../../src/response/fishing/res';
import { fishingWeightGrams, parseFishingCommand } from '../../src/response/fishing/commands';
import { parseFishingView, validFishingReference, type FishingView } from '../../src/api/bot/fishing';
import { createGameRouter, matchesGameCommand } from '../../src/router';
import { parseBackendNormalPaymentSettlement } from '../../src/api/bot/sponsor-payment';
import { businessEnvelope, gameFixture } from './fixture';
import { ImageCache } from '../../src/utils/imageCdn';

const immediateViews = JSON.parse(readFileSync(new URL('../fixtures/fishing-immediate-views-actual.json', import.meta.url), 'utf8'));

before(() => mock.timers.enable({ apis: ['setInterval', 'setTimeout'] }));

const ref = 'r1_1_y_mh9of000_0123456789abcdef01234567';
const defaultBarCommands = ['/我', '/属性面板', '/查看主线', '/我的活动', '/商店'];
const captures: unknown[] = [];
const base = (changes: Partial<FishingView> = {}): FishingView => ({
  rulesVersion: 'fishing-v0.13', view: 'overview', title: '洞府垂钓', status: 'idle',
  sections: [{ title: '筑基水域', id: '', suffix: '', lines: ['状态：未垂钓', '等级：钓技二级 / 九级', '数量：灵鳞钱8,640'], actions: [{ label: '查看渔获', command: '/垂钓 渔获 1' }] }],
  footer: [{ label: '垂钓', command: '/垂钓' }, { label: '钓具', command: '/垂钓 钓具 1' }, { label: '渔市', command: '/垂钓 渔市 coin 1' }, { label: '帮助', command: '/垂钓 帮助' }],
  ...changes
});

function delivered(result: TestRunResult, command: string, messages = 1) {
  assert.deepEqual(result.errors, []);
  assert.equal(result.messages.length, messages);
  const walk = (nodes: unknown[]) => {
    for (const raw of nodes) {
      const node = raw as { type: string; value?: unknown; options?: Record<string, unknown> };
      if (node.type === 'MD.button') {
        assert.equal(node.options?.autoEnter, false);
        assert.ok(!Object.hasOwn(node.options ?? {}, 'show'));
        assert.ok([...String(node.options?.data)].length <= 80);
      }
      if (Array.isArray(node.value)) walk(node.value);
    }
  };
  for (const message of result.messages) {
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    walk(message.nodes);
  }
  const message = result.messages.at(-1)!;
  const view = inspectMessage(message.nodes);
  captures.push({ command, text: view.text, commands: view.commands, nodes: message.nodes });
  return view;
}

test('垂钓紧凑主页配置按钮经真实路由发送', async t => {
  const rodId = 'fr_' + 'a'.repeat(32);
  const startCommand = `/垂钓 按配置开钓 1 3 ${rodId}`;
  const section = (lines: string[], actions: FishingView['footer'] = []) => ({ title: '', id: '', suffix: '', lines, actions });
  const { app, requests } = await gameFixture(t, request => {
    const { view } = request.body.arguments as { view?: string };
    if (request.path.endsWith('/fishing.start-current')) {
      return businessEnvelope(request.bid, base({ view: 'receipt', title: '已开钓', sections: [section(['状态：垂钓中'])], footer: [] }));
    }
    if (view === 'start') {
      return businessEnvelope(request.bid, base({ view: 'start', title: '垂钓 · 调整配置', sections: [section(['时长上限：3小时'])],
        footer: [{ label: '按此配置开钓', command: startCommand }]
      }));
    }
    assert.equal(view, 'overview');
    return businessEnvelope(request.bid, base({ status: 'home-compact', sections: [section(['预计可钓：8小时（上限12小时）'], [
      { label: '调整配置', command: '/垂钓 配置' }
    ])], footer: [] }));
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const send = async (command: string) => delivered(await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' })), command);
  const home = await send('/垂钓');
  assert.match(home.text, /预计可钓：8小时/);
  const config = await send(home.commands.find(command => command === '/垂钓 配置')!);
  assert.match(config.text, /时长上限：3小时/);
  await send(config.commands.find(command => command === startCommand)!);
  assert.deepEqual(requests[2].body.arguments, { kind: 'start-current', sku: 'config', waterLevel: 1, hours: 3, rodId });
});

after(async () => {
  mock.timers.reset();
  if (process.env.FISHING_PREVIEW_OUTPUT) {
    mkdirSync(dirname(process.env.FISHING_PREVIEW_OUTPUT), { recursive: true });
    writeFileSync(process.env.FISHING_PREVIEW_OUTPUT, JSON.stringify({ note: '真实处理器与Format离线节点；后端及平台由夹具模拟。', captures }, null, 2));
  }
  await shutdownLogger();
});

test('垂钓统一首页在相同位置显示配置，续钓和捕灵网直接执行', async t => {
  const sessionId = 'fs_' + 'a'.repeat(32);
  const start = '/垂钓 开钓';
  const renew = '/垂钓 继续垂钓 ' + sessionId;
  const net = '/垂钓 捕灵网';
  const market = '/商店 渔市';
  const probability = '/垂钓 当前概率';
  const action = (label: string, command: string) => ({ label, command });
  const footer = [
    action('垂钓记录', '/垂钓 记录'), action('渔获', '/储物袋 渔获'), action('渔市', market),
    action('锦鲤赐福', '/垂钓 赐福'), action('沧澜钓仙会', '/垂钓 大赛')
  ];
  let active = false;
  // 统一首页：配置入口贴在同一事实行右侧，各入口在同一个引用块内。
  const asset = (lines: string[], label: string, command: string) => ({ title: '', id: '', suffix: '', quote: true, lines, actions: [action(label, command)] });
  const { app, requests } = await gameFixture(t, request => {
    if (request.path.endsWith('/shops.list')) {
      return businessEnvelope(request.bid, {
        access: { hasCompanion: false, isFoundationRealm: false, canUseReputationShop: false, visibleShopCodes: ['FISHING'], deniedReason: null },
        currencies: { spiritStone: 500, spiritsCrystal: 0, spiritsMilk: 0, signInCoin: 0, towerScore: 0, reputation: 0, tongxin: 0, greenBottle: 0, fishingCoin: 20 },
        products: [], page: 1, totalPages: 1, total: 0
      });
    }
    if ((request.body.arguments as { view?: string }).view === 'probabilities') {
      return businessEnvelope(request.bid, base({ view: 'probabilities', title: '垂钓 · 当前概率', sections: [], footer: [] }));
    }
    if (['/fishing.start-current', '/fishing.renew-current', '/fishing.use-net-current'].some(route => request.path.endsWith(route))) {
      return businessEnvelope(request.bid, base({ view: 'receipt', title: '操作完成', sections: [], footer: [] }));
    }
    return businessEnvelope(request.bid, base({
      status: 'home-unified',
      sections: [
        asset([active ? '状态：🎣垂钓中🎣' : '状态：👐可开钓👐', '水域：炼气水域', '等级：钓技 Lv.2', '经验：0 / 800'], '升级', '/垂钓 升塘'),
        asset(['钓竿：青竹灵竿 · 一阶'], '换竿', '/垂钓 钓具 1'),
        asset(['鱼饵：素灵饵2份'], '换饵', '/垂钓 饵料'),
        asset(['窝料：未打窝'], '打窝', '/垂钓 打窝'),
        asset(['每竿用时：10分钟', '预计可钓：20分钟（上限12小时）'], '当前概率', probability),
        {
        title: '操作', id: '', suffix: '', quote: true, lines: [],
        actions: [
          active ? action('继续垂钓', renew) : action('开始垂钓', start),
          ...[[3, '3小时'], [6, '6'], [12, '12']].map(([hours, label]) => action(String(label), `${active ? renew : start} ${hours}`)),
          ...(active ? [action('结束垂钓', '/垂钓 收竿')] : []),
          action('捕灵网', net), action('领免费窝料', '/垂钓 每日补给')
        ]
      }], footer
    }));
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const send = async (command: string) => delivered(await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' })), command);
  const ready = await send('/垂钓');
  assert.match(ready.text, /状态：👐可开钓👐/);
  assert.match(ready.text, /‹开始垂钓› *‹3小时› *‹6› *‹12›\n> *‹捕灵网›/);
  const settings = ['/垂钓 升塘', '/垂钓 钓具 1', '/垂钓 饵料', '/垂钓 打窝', probability];
  assert.deepEqual(ready.commands.slice(0, 5), settings);
  assert.deepEqual(ready.commands.slice(5, 9), [start, `${start} 3`, `${start} 6`, `${start} 12`]);
  assert.ok(!ready.commands.includes('/垂钓 收竿'));
  await send(ready.commands.find(command => command === market)!);
  assert.ok(requests.at(-1)!.path.endsWith('/shops.list'));
  assert.deepEqual(requests.at(-1)!.body.arguments, { page: 1, shopCode: 'FISHING' });
  const probabilities = await send(ready.commands.find(command => command === probability)!);
  assert.match(probabilities.text, /垂钓 · 当前概率/);
  assert.ok(requests.at(-1)!.path.endsWith('/fishing.query'));
  assert.deepEqual(requests.at(-1)!.body.arguments, { view: 'probabilities' });
  await send(ready.commands.find(command => command === `${start} 3`)!);
  assert.ok(requests.at(-1)!.path.endsWith('/fishing.start-current'));
  assert.deepEqual(requests.at(-1)!.body.arguments, { kind: 'start-current', hours: 3 });
  active = true;
  const fishing = await send('/垂钓');
  assert.match(fishing.text, /状态：🎣垂钓中🎣/);
  assert.match(fishing.text, /‹继续垂钓› *‹3小时› *‹6› *‹12›\n> *‹结束垂钓›/);
  assert.deepEqual(fishing.commands.slice(5, 9), [renew, `${renew} 3`, `${renew} 6`, `${renew} 12`]);
  assert.ok(fishing.commands.includes('/垂钓 收竿'));
  assert.ok(!fishing.commands.includes('/垂钓 开钓'));
  assert.deepEqual(fishing.commands.slice(0, 5), settings);
  assert.ok(fishing.commands.includes(market));

  await send(fishing.commands.find(command => command === renew)!);
  assert.ok(requests.at(-1)!.path.endsWith('/fishing.renew-current'));
  assert.deepEqual(requests.at(-1)!.body.arguments, { sessionId });
  await send(fishing.commands.find(command => command === `${renew} 12`)!);
  assert.ok(requests.at(-1)!.path.endsWith('/fishing.renew-current'));
  assert.deepEqual(requests.at(-1)!.body.arguments, { sessionId, hours: 12 });
  await send(fishing.commands.find(command => command === net)!);
  assert.ok(requests.at(-1)!.path.endsWith('/fishing.use-net-current'));
  assert.deepEqual(requests.at(-1)!.body.arguments, {});
  assert.equal(requests.length, 8);
});

test('垂钓首页打开统一记录，三类标签、翻页和单竿战报可手动发送', async t => {
  const recordCommand = '/垂钓 记录';
  const castId = 'fc_' + 'a'.repeat(32);
  const reportCommand = `/垂钓 战报 ${castId}`;
  const action = (label: string, command: string) => ({ label, command });
  const fish = { title: '凝露鲈', id: castId, suffix: '',
    lines: ['时间：11-17 19:42', '重量：9.526 kg', '结果：战胜，已获鱼'], actions: [action('查看战报', reportCommand)] };
  const other = { title: '矿石精华', id: 'fc_' + 'b'.repeat(32), suffix: '',
    lines: ['时间：11-17 19:32', '数量：2', '结果：已结算'], actions: [action('查看战报', '/垂钓 战报 fc_' + 'b'.repeat(32))] };
  const { app, requests } = await gameFixture(t, request => {
    const { view, sku, page } = request.body.arguments as { view?: string; sku?: string; page?: number };
    if (view === 'overview') return businessEnvelope(request.bid, base({ footer: [action('垂钓记录', recordCommand)] }));
    if (view === 'cast') return businessEnvelope(request.bid, base({ view: 'cast', title: '垂钓 · 本次战报', sections: [fish] }));
    const tab = sku === 'records-fish' ? '鱼类' : sku === 'loot' ? '其他' : '全部';
    const total = tab === '鱼类' ? 100 : tab === '其他' ? 23 : 123;
    return businessEnvelope(request.bid, base({
      view: 'history', title: '垂钓 · 记录', status: tab,
      navRows: [['全部', '鱼类', '其他'].map(label => action(label, `${recordCommand} ${label}`))],
      sections: tab === '鱼类' ? [fish] : tab === '其他' ? [other] : [fish, other],
      emphasisNames: [fish.title, other.title],
      nav: { page: page ?? 1, totalPages: Math.ceil(total / 5), total, command: `${recordCommand} ${tab} {page}` },
      footer: [action('返回', '/垂钓'), action('渔获', '/储物袋 渔获'), action('钓具', '/垂钓 钓具'), action('渔市', '/垂钓 渔市')]
    }));
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const open = (text: string) => app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
  const home = delivered(await open('/垂钓'), '/垂钓');
  assert.ok(home.text.includes('‹垂钓记录›') && home.commands.includes(recordCommand));
  const result = await open(recordCommand);
  const records = delivered(result, recordCommand);
  assert.match(records.text, /^垂钓 · 记录\s+‹▸全部› *‹鱼类› *‹其他›/);
  assert.match(records.text, /> 凝露鲈\n> 时间：11-17 19:42\n> 重量：9\.526 kg\n> 结果：战胜，已获鱼\n> *‹查看战报›/);
  assert.match(records.text, /> 矿石精华\n> 时间：11-17 19:32\n> 数量：2\n> 结果：已结算\n> *‹查看战报›/);
  assert.match(records.text, /第1\/25页 · 共123条 +‹下一页›\s+‹返回› *‹渔获› *‹钓具› *‹渔市›/);
  assert.doesNotMatch(records.text, /fc_|类型：|说明：|回合数：/);
  const markdown = result.messages[0].nodes.find(node => node.type === 'Markdown');
  assert.ok(markdown);
  const blocks = markdown.value.filter(node => node.type === 'MD.blockquote');
  assert.equal(blocks.length, 2);
  for (const [index, item] of [fish, other].entries()) {
    const block = blocks[index];
    assert.ok(Array.isArray(block.value));
    assert.deepEqual(block.value[0], { type: 'MD.bold', value: item.title });
  }
  await open(records.commands.find(command => command === `${recordCommand} 全部 2`)!);
  for (const [category, name] of [['鱼类', fish.title], ['其他', other.title]]) {
    const tab = delivered(await open(records.commands.find(command => command === `${recordCommand} ${category}`)!), category);
    assert.ok(tab.text.includes(`‹▸${category}›`) && tab.text.includes(name));
    assert.ok(!tab.text.includes(category === '鱼类' ? other.title : fish.title));
  }
  const old = delivered(await open('/垂钓 杂获 2'), '旧杂获入口');
  assert.match(old.text, /^垂钓 · 记录\s+‹全部› *‹鱼类› *‹▸其他›/);
  await open(records.commands.find(command => command === reportCommand)!);
  assert.deepEqual(requests.slice(1).map(request => request.body.arguments), [
    { view: 'history', sku: 'records-all', page: 1 },
    { view: 'history', sku: 'records-all', page: 2 },
    { view: 'history', sku: 'records-fish', page: 1 },
    { view: 'history', sku: 'loot', page: 1 },
    { view: 'history', sku: 'loot', page: 2 },
    { view: 'cast', castId }
  ]);
});

test('垂钓四入口注册，首页真实组件发送且全部蓝链只填手发', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, base()));
  for (const command of ['/垂钓', '/渔获', '/钓具', '/渔市']) assert.ok(app.run(()=>matchesGameCommand({ name: 'private.message.create', MessageText: command })));
  const view = delivered(await app.runHandler(handler, app.events.privateMessage({ text: '/垂钓', platform: 'qq-bot' })), '/垂钓');
  assert.match(view.text, /洞府垂钓/);
  assert.match(view.text, /钓技二级 \/ 九级/);
  assert.deepEqual(requests[0].body.arguments, { view: 'overview' });
  assert.equal(requests[0].path, '/api/v2/robot/business/fishing.query');
});

test('鱼种聚合与单种实例独立分页，详情带原返回层级', async t => {
  const { app, requests } = await gameFixture(t, request => {
    const input = request.body.arguments as { view: string };
    if (input.view === 'species') return businessEnvelope(request.bid, base({ view: 'species', title: '储物袋 · 渔获鱼种', sections: [{ title: '金须鲤', id: 'fishing_r2_b', suffix: '', lines: ['境界：筑基', '数量：8尾'], actions: [{ label: '查看该种', command: '/垂钓 鱼种 fishing_r2_b 1 2' }] }], nav: { page: 2, totalPages: 3, total: 12, command: '/垂钓 渔获 {page}' } }));
    if (input.view === 'instances') return businessEnvelope(request.bid, base({ view: 'instances', title: '金须鲤 · 筑基', sections: [{ title: '金须鲤', id: 'F0186', suffix: '', lines: ['重量：1.840 kg', '状态：可出售'], actions: [{ label: '详情', command: '/垂钓 鱼 F0186 3 2' }] }], nav: { page: 3, totalPages: 3, total: 12, command: '/垂钓 鱼种 fishing_r2_b {page} 2' }, footer: [{ label: '返回鱼种', command: '/垂钓 渔获 2' }] }));
    return businessEnvelope(request.bid, base({ view: 'fish', title: '金须鲤', sections: [{ title: '金须鲤', id: 'F0186', suffix: '', lines: ['重量：1.840 kg', '状态：可出售'], actions: [] }], footer: [{ label: '返回该种', command: '/垂钓 鱼种 fishing_r2_b 3 2' }] }));
  });
  const first = delivered(await app.runHandler(handler, app.events.privateMessage({ text: '/垂钓 渔获 2', platform: 'qq-bot' })), '/垂钓 渔获 2');
  assert.match(first.text, /第2\/3页/);
  assert.ok(first.commands.includes('/垂钓 渔获 3'));
  const second = delivered(await app.runHandler(handler, app.events.privateMessage({ text: '/垂钓 鱼种 fishing_r2_b 3 2', platform: 'qq-bot' })), '/垂钓 鱼种 fishing_r2_b 3 2');
  assert.ok(second.commands.includes('/垂钓 渔获 2'));
  assert.ok(second.commands.includes('/垂钓 鱼 F0186 3 2'));
  const third = delivered(await app.runHandler(handler, app.events.privateMessage({ text: '/垂钓 鱼 F0186 3 2', platform: 'qq-bot' })), '/垂钓 鱼 F0186 3 2');
  assert.ok(third.commands.includes('/垂钓 鱼种 fishing_r2_b 3 2'));
  assert.deepEqual(requests.map(request => request.body.arguments), [
    { view: 'species', page: 2 }, { view: 'instances', speciesId: 'fishing_r2_b', page: 3, returnPage: 2 }, { view: 'fish', catchId: 'F0186', page: 3, returnPage: 2 }
  ]);
});

test('真实预览按钮可完整往返原r1_y，重复确认只请求原引用', async t => {
  let credits = 0;
  const settled = new Set<string>();
  const { app, requests } = await gameFixture(t, request => {
    if (request.path.endsWith('.preview')) return businessEnvelope(request.bid, base({ view: 'preview', title: '升竿预览', sections: [{ title: '青竹灵竿', id: 'R186', suffix: '', lines: ['等级：一阶 → 二阶', '消耗：250灵鳞钱、矿石精华2、水灵砂10'], actions: [] }], confirmationRef: ref, operationId: 'upgrade-original', expiresAt: '2026-11-03T22:00:00+08:00' }));
    assert.deepEqual(request.body.arguments, { ref });
    if (!settled.has(ref)) { settled.add(ref); credits++; }
    return businessEnvelope(request.bid, base({ view: 'receipt', title: '原升竿回执', operationId: 'upgrade-original', status: 'completed' }));
  });
  const preview = delivered(await app.runHandler(handler, app.events.privateMessage({ text: '/垂钓 升竿 R186', platform: 'qq-bot' })), '/垂钓 升竿 R186');
  const command = preview.commands.find(command => command.startsWith('/垂钓 确认 '))!;
  assert.equal(command, `/垂钓 确认 ${ref}`);
  assert.ok(preview.commands.includes('/垂钓'));
  assert.deepEqual(requests[0].body.arguments, { kind: 'rod-upgrade', rodId: 'R186' });
  for (const messageId of ['confirm-original', 'confirm-original', 'confirm-new-message']) delivered(await app.runHandler(handler, app.events.privateMessage({ text: command, platform: 'qq-bot', messageId })), command);
  assert.equal(credits, 1);
  assert.equal(requests.filter(request => request.path.endsWith('.preview')).length, 1);
  assert.equal(requests.filter(request => request.path.endsWith('.confirm')).length, 3);
  assert.equal(requests[1].idempotencyKey, requests[2].idempotencyKey);
});

test('开钓只提交有限已有饵窝配置，不自动购买或增加预留', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, base({ view: 'preview', confirmationRef: ref, operationId: 'start-original', expiresAt: '2026-11-03T22:00:00Z' })));
  const command = '/垂钓 开钓 2 12 R186 素灵饵 80 聚鳞散 2';
  delivered(await app.runHandler(handler, app.events.privateMessage({ text: command, platform: 'qq-bot' })), command);
  assert.deepEqual(requests[0].body.arguments, { kind: 'start', waterLevel: 2, hours: 12, rodId: 'R186', baitType: 'plain', baitCount: 80, chumType: 'basic', chumCount: 2, chumTier: 0 });
  assert.equal(requests.length, 1);
});

test('缺饵开钓显示素灵饵总价，确认链接只提交原购买报价', async t => {
  const confirmationRef = 'r1_1_y_1z141z3_0123456789abcdef01234567';
  const confirmCommand = `/垂钓 确认 ${confirmationRef}`;
  const operationId = 'bait-start-original';
  const section = (lines: string[]) => ({ title: '', id: '', suffix: '', lines, actions: [] });
  const { app, requests } = await gameFixture(t, request => {
    if (request.path.endsWith('/fishing.start-current')) {
      return businessEnvelope(request.bid, base({
        view: 'start-bait-purchase-preview',
        title: '垂钓 · 补饵确认',
        confirmationRef,
        operationId,
        expiresAt: '2026-11-16T10:05:00Z',
        sections: [section(['当前可用鱼饵：0份', '购买：素灵饵×100', '费用：10000灵石', '确认后购买鱼饵并开始垂钓。'])],
        footer: [{ label: '确认购买并开钓', command: confirmCommand }, { label: '取消', command: '/垂钓' }]
      }));
    }
    if (request.path.endsWith('/fishing.query')) {
      return businessEnvelope(request.bid, base());
    }
    assert.ok(request.path.endsWith('/fishing.confirm'));
    assert.deepEqual(request.body.arguments, { ref: confirmationRef });
    return businessEnvelope(request.bid, base({
      view: 'receipt',
      title: '已购买鱼饵并开始垂钓',
      operationId,
      status: 'completed',
      sections: [section(['消耗：10000灵石', '购买：素灵饵×100'])],
      footer: [{ label: '返回垂钓', command: '/垂钓' }]
    }));
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const send = async (command: string, captureLabel: string) =>
    delivered(await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' })), captureLabel);
  const preview = await send('/垂钓 开钓', '缺饵开钓确认');
  assert.match(preview.text, /购买：素灵饵×100.*费用：10000灵石/s);
  assert.match(preview.text, /确认购买并开钓.*取消/s);
  assert.match(preview.text, /预览有效5分钟/);
  assert.deepEqual(requests[0].body.arguments, { kind: 'start-current' });
  assert.equal(requests.length, 1);

  await send(preview.commands.find(command => command === '/垂钓')!, '取消补饵返回垂钓');
  assert.equal(requests.length, 2);
  assert.ok(requests[1].path.endsWith('/fishing.query'));

  const confirm = preview.commands.find(command => command === confirmCommand);
  assert.ok(confirm);
  assert.ok([...confirm].length <= 80);
  const receipt = await send(confirm, '补饵开钓完成');
  assert.match(receipt.text, /已购买鱼饵并开始垂钓/);
  assert.ok(!receipt.commands.includes(confirm));
  assert.equal(requests.length, 3);
});

test('鱼饵不足时展示服务端混合补饵清单和总价', async t => {
  const startCommand = '/垂钓 按配置开钓 1 4 R186';
  const { app, requests } = await gameFixture(t, request =>
    businessEnvelope(request.bid, base({
      view: 'start-bait-purchase-preview',
      title: '垂钓 · 补饵确认',
      confirmationRef: ref,
      operationId: 'configured-bait-start',
      expiresAt: '2026-11-16T10:05:00Z',
      sections: [{
        title: '', id: '', suffix: '',
        lines: ['当前可用鱼饵：17份', '本次垂钓需要：24份（4小时）', '购买：聚灵饵×3、素灵饵×4', '费用：1000灵石', '确认后购买鱼饵并开始垂钓。'],
        actions: []
      }],
      footer: [{ label: '确认购买并开钓', command: `/垂钓 确认 ${ref}` }, { label: '取消', command: '/垂钓' }]
    }))
  );
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const result = await app.dispatch(app.events.privateMessage({ text: startCommand, platform: 'qq-bot' }));
  const preview = delivered(result, '混合鱼饵补足确认');
  assert.match(preview.text, /本次垂钓需要：24份（4小时）.*购买：聚灵饵×3、素灵饵×4.*费用：1000灵石/s);
  assert.ok(preview.commands.includes(`/垂钓 确认 ${ref}`));
  assert.equal(requests.length, 1);
  assert.ok(requests[0].path.endsWith('/fishing.start-current'));
  assert.deepEqual(requests[0].body.arguments, { kind: 'start-current', sku: 'config', waterLevel: 1, hours: 4, rodId: 'R186' });
});

test('续钓缺饵按原会话显示购买明细和背包备用饵，再由原引用确认', async t => {
  const sessionId = 'fs_' + 'a'.repeat(32);
  const renew = `/垂钓 继续垂钓 ${sessionId} 6`;
  const confirm = `/垂钓 确认 ${ref}`;
  const { app, requests } = await gameFixture(t, request => {
    if (request.path.endsWith('/fishing.renew-current')) {
      return businessEnvelope(request.bid, base({
        view: 'renew-bait-purchase-preview',
        title: '垂钓 · 续钓补饵确认',
        confirmationRef: ref,
        operationId: 'renew-bait-original',
        expiresAt: '2026-11-16T10:05:00Z',
        sections: [{
          title: '', id: '', suffix: '',
          lines: ['本次续钓需要：36份（6小时）', '背包补充：定鳞饵×12', '购买：聚灵饵×3、素灵饵×4', '费用：1000灵石'],
          actions: []
        }],
        footer: [{ label: '确认补饵并继续垂钓', command: confirm }, { label: '取消', command: '/垂钓' }]
      }));
    }
    assert.ok(request.path.endsWith('/fishing.confirm'));
    return businessEnvelope(request.bid, base({ view: 'receipt', title: '继续垂钓完成', operationId: 'renew-bait-original' }));
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const send = async (command: string, captureLabel: string) =>
    delivered(await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' })), captureLabel);
  const preview = await send(renew, '续钓补饵确认');
  assert.match(preview.text, /本次续钓需要：36份（6小时）.*背包补充：定鳞饵×12.*购买：聚灵饵×3、素灵饵×4.*费用：1000灵石/s);
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].body.arguments, { sessionId, hours: 6 });
  const confirmFromPage = preview.commands.find(command => command === confirm);
  assert.ok(confirmFromPage);
  const receipt = await send(confirmFromPage, '补饵续钓完成');
  assert.match(receipt.text, /继续垂钓完成/);
  assert.deepEqual(requests[1].body.arguments, { ref });
  assert.equal(requests.length, 2);
});

test('同一查询消息重投取得新观察，不沿用旧页面幂等回放', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, base()));
  const event = app.events.privateMessage({ text: '/垂钓', platform: 'qq-bot', messageId: 'same-query-message' });
  for (let i = 0; i < 2; i++) delivered(await app.runHandler(handler, event), '/垂钓');
  assert.notEqual(requests[0].idempotencyKey, requests[1].idempotencyKey);
});

for (const command of [
  '/垂钓 确认 '+ref.slice(0, -1), '/垂钓 确认 '+ref.replace('_y_', '_f_'), '/垂钓 确认 '+ref+' extra',
  '/垂钓 鱼种 fishing_r2_b 0', '/垂钓 鱼 F0186 -1', '/垂钓 渔获 9007199254740992',
  '/垂钓 开钓 2 2 R1 素灵饵 10', '/垂钓 开钓 2 24 R1 素灵饵 288', '/垂钓 开钓 2 6 R1 素灵饵 40 聚鳞散 1001',
  '/垂钓 开钓 0', '/垂钓 开钓 13', '/垂钓 开钓 1.5', '/垂钓 继续垂钓 3', '/垂钓 继续垂钓 fs_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 13',
  '/垂钓 购买 coin bait_plain 1.5', '/垂钓 兑换 道晶 1', '/垂钓 升塘 extra', '/垂钓 建塘 extra'
]) test(`无效垂钓指令零后端请求：${command}`, async t => {
  const { app, requests } = await gameFixture(t, () => { throw new Error('invalid input must not request'); });
  const view = delivered(await app.runHandler(handler, app.events.privateMessage({ text: command, platform: 'qq-bot' })), command);
  assert.match(view.text, /参数错误/);
  assert.equal(requests.length, 0);
});

test('非本包消息继续事件链而不发送或访问后端', async t => {
  const { app, requests } = await gameFixture(t, () => { throw new Error('unmatched must not request'); });
  for (const command of ['/垂钓别人的', '/其他插件 hello', '普通聊天']) {
    const result = await app.runHandler(handler, app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 0);
    assert.equal(result.nextCalls.length, 1);
  }
  assert.equal(requests.length, 0);
});

test('DTO拒绝跨主体引用、超长动作、超页实例以及损坏数字', () => {
  assert.ok(validFishingReference(ref));
  assert.throws(() => parseFishingView(base({ confirmationRef: ref, operationId: 'x', expiresAt: '2026-11-03T22:00:00Z' }), 2));
  assert.throws(() => parseFishingView(base({ footer: [{ label: '坏编号', command: '/垂钓 鱼 '+ 'x'.repeat(80) }] })));
  assert.throws(() => parseFishingView(base({ view: 'instances', sections: Array.from({ length: 6 }, () => base().sections[0]) })));
  assert.throws(() => parseFishingView(base({ nav: { page: 2, totalPages: 1, total: 1, command: '/垂钓 渔获 {page}' } })));
  assert.throws(() => parseFishingView({ ...base(), sections: [{ ...base().sections[0], id: 9007199254740992 }] }));
  assert.throws(() => parseFishingView(base({ view: 'start-bait-purchase-preview' })));
  assert.throws(() => parseFishingView(base({ view: 'renew-bait-purchase-preview' })));
  const maxRef = 'r1_2gosa7pa2gv_y_2gosa7pa2gv_0123456789abcdef01234567';
  assert.ok(validFishingReference(maxRef));
  assert.ok([...`/垂钓 确认 ${maxRef}`].length <= 80);
  const parsed = parseFishingCommand(`/垂钓 确认 ${maxRef}`);
  assert.ok(parsed && 'operation' in parsed);
  assert.equal(parsed.operation, 'fishing.confirm');
});

test('查询和预览响应未通过校验时分别提示重试原操作', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, base({ rulesVersion: '' })));
  const run = async (text: string) => delivered(await app.runHandler(handler, app.events.privateMessage({ text, platform: 'qq-bot' })), text);

  const query = await run('/垂钓');
  assert.match(query.text, /查询未完成.*重试原查询/s);
  assert.doesNotMatch(query.text, /预览|确认/);

  const preview = await run('/垂钓 建塘');
  assert.match(preview.text, /预览未完成.*收到新预览后再确认/s);
  assert.ok(preview.commands.every(command => !command.startsWith('/垂钓 确认')));
  assert.deepEqual(requests.map(request => request.path.split('/').at(-1)), ['fishing.query', 'fishing.preview']);
});

test('提交回执发送失败后只提供原引用重试，不重建新预览', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, base({ view: 'receipt', status: 'completed', operationId: 'original' })));
  let sent = 0;
  app.actions.on('message.send', () => [createResult(++sent === 1 ? ResultCode.Fail : ResultCode.Ok, 'fixture delivery', null)]);
  const command = `/垂钓 确认 ${ref}`;
  const result = await app.runHandler(handler, app.events.privateMessage({ text: command, platform: 'qq-bot' }));
  assert.equal(result.messages.length, 2);
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Fail);
  const view = inspectMessage(result.messages[1].nodes);
  assert.ok(view.commands.includes(command));
  assert.equal(requests.length, 1);
  assert.ok(requests[0].path.endsWith('.confirm'));
});

test('垂钓统一首页的配置入口贴在同一事实行右侧', async t => {
  const sessionId = 'fs_' + 'a'.repeat(32);
  const renew = `/垂钓 继续垂钓 ${sessionId}`;
  const section = (lines: string[], actions: FishingView['footer']) => ({ title: '', id: '', suffix: '', quote: true, lines, actions });
  const sections = [
    section(['状态：🎣垂钓中🎣', '水域：洞虚水域', '等级：钓技 Lv.7', '经验：26646 / 50000'], [{ label: '升级', command: '/垂钓 升塘' }]),
    section(['钓竿：照渊寻珍竿 · 六阶'], [{ label: '换竿', command: '/垂钓 钓具 1' }]),
    section(['鱼饵：唤王饵 719份'], [{ label: '换饵', command: '/垂钓 饵料' }]),
    section(['窝料：未打窝'], [{ label: '打窝', command: '/垂钓 打窝' }]),
    section(['每竿用时：10分钟', '预计可钓：9小时3分钟（上限12小时）'], [{ label: '当前概率', command: '/垂钓 当前概率' }]),
    { ...section([], [{ label: '继续垂钓', command: renew }, { label: '3小时', command: `${renew} 3` }, { label: '6', command: `${renew} 6` },
      { label: '12', command: `${renew} 12` }, { label: '结束垂钓', command: '/垂钓 收竿' }, { label: '捕灵网', command: '/垂钓 捕灵网' }]), title: '操作' }
  ];
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, base({ status: 'home-unified', sections })));
  const view = delivered(await app.runHandler(handler, app.events.privateMessage({ text: '/垂钓', platform: 'qq-bot' })), '统一首页·配置入口');
  // 每个引用块只放它自己的事实和入口，入口贴在所属事实行末尾。
  assert.match(view.text, /> 状态：🎣垂钓中🎣\n> 水域：洞虚水域 ‹升级›\n> 等级：钓技 Lv\.7\n> 经验：26646 \/ 50000$/m);
  assert.match(view.text, /> 钓竿：照渊寻珍竿 · 六阶 ‹换竿›/);
  assert.match(view.text, /> 鱼饵：唤王饵 719份 ‹换饵›/);
  assert.match(view.text, /> 窝料：未打窝 ‹打窝›/);
  assert.match(view.text, /> 每竿用时：10分钟 ‹当前概率›\n> 预计可钓：9小时3分钟（上限12小时）$/m);
  assert.match(view.text, /‹继续垂钓› *‹3小时› *‹6› *‹12›\n> *‹结束垂钓›\n> *‹捕灵网›/);
  assert.ok(!/等级：钓技 Lv\.7 ‹换竿›|经验：26646 \/ 50000 ‹换饵›|钓竿：照渊寻珍竿 · 六阶 ‹打窝›/.test(view.text));
});

for (const layout of ['旧版合并配置', '新版分块配置']) {
  test(`垂钓统一首页接受服务端双按钮龙鲤奇遇 · ${layout}`, async t => {
    const bossCommand = '/垂钓 奇遇 fb_' + 'a'.repeat(32);
    const section = (title: string, lines: string[], actions: FishingView['footer']): FishingView['sections'][number] => ({
      title, id: '', suffix: '', quote: true, lines, actions
    });
    const configuration = [
      section('', ['状态：可开钓', '水域：炼气水域'], [{ label: '升级', command: '/垂钓 升塘' }]),
      section('', ['钓竿：青竹灵竿'], [{ label: '换竿', command: '/垂钓 钓具 1' }]),
      section('', ['鱼饵：素灵饵2份'], [{ label: '换饵', command: '/垂钓 饵料' }]),
      section('', ['窝料：未打窝'], [{ label: '打窝', command: '/垂钓 打窝' }]),
      section('', ['每竿用时：10分钟', '预计可钓：20分钟'], [{ label: '当前概率', command: '/垂钓 当前概率' }])
    ];
    const start = '/垂钓 开钓';
    const operation = section('操作', [], [
      { label: '开始垂钓', command: start },
      { label: '3小时', command: `${start} 3` },
      { label: '6', command: `${start} 6` },
      { label: '12', command: `${start} 12` },
      { label: '捕灵网', command: '/垂钓 捕灵网' },
      { label: '领免费窝料', command: '/垂钓 每日补给' }
    ]);
    const encounter = section('上古龙鲤', ['水域异动，上古龙鲤现身！', '境界：炼气 · 大圆满', '状态：等待挑战'], [
      { label: '垂钓奇遇', command: bossCommand },
      { label: '我的队伍', command: '/我的队伍' }
    ]);
    const facts = layout === '旧版合并配置'
      ? [section('', configuration.flatMap(block => block.lines), configuration.flatMap(block => block.actions))]
      : configuration;
    const home = base({ status: 'home-unified', sections: [...facts, operation, encounter] });
    const { app } = await gameFixture(t, request => businessEnvelope(request.bid, home));
    const view = delivered(await app.runHandler(handler, app.events.privateMessage({ text: '/垂钓', platform: 'qq-bot' })), '统一首页·龙鲤奇遇');

    assert.match(view.text, /垂钓奇遇/);
    assert.doesNotMatch(view.text, /查询未完成/);
    assert.ok(view.commands.includes(bossCommand));
    assert.ok(operation.actions.every(({ command }) => view.commands.includes(command)));

    const oversizedEncounter = { ...encounter, actions: [...encounter.actions, { label: '帮助', command: '/垂钓 帮助' }] };
    assert.throws(() => parseFishingView({ ...home, sections: [...facts, operation, oversizedEncounter] }), { code: 'SDK_INVALID_RESPONSE' });
  });
}

for (const hasBoss of [false, true]) test(`垂钓主页顶栏按奇遇状态显示，礼包在设置左边 · ${hasBoss ? '遇见后' : '遇见前'}`,async t=>{
  const sections = [
    {title:'',id:'',suffix:'',lines:['水域：炼气水域','等级：钓技 Lv.2','经验：562.4 / 1500','灵鳞钱：0'],actions:[{label:'开辟',command:'/垂钓 升塘'}]},
    {title:'',id:'',suffix:'',lines:['照渊寻珍竿 · 一阶','鱼饵：唤王饵 · 余74份','窝料：升灵散 · 余03:27','收益周期：9分钟'],actions:[{label:'更换钓具',command:'/垂钓 钓具 1'},{label:'更换饵料',command:'/垂钓 饵料'},{label:'打窝',command:'/垂钓 打窝'}]},
    {title:'',id:'',suffix:'',lines:['本次渔获：6尾','杂获：3件','预计收竿：明日05:01'],actions:[{label:'查询',command:'/垂钓 渔获记录 1'},{label:'查询',command:'/垂钓 杂获 1'}]},
    {title:'',id:'',suffix:'',lines:['🎣持续垂钓中🎣'],actions:[{label:'结束垂钓',command:'/垂钓 收竿'},{label:'使用渔具',command:'/垂钓 渔具'}]}
  ];
  const bossCommand = '/垂钓 奇遇 fb_' + 'a'.repeat(32);
  if (hasBoss) sections.splice(3, 0, {title:'上古龙鲤',id:'',suffix:'',lines:['水域异动，上古龙鲤现身！'],actions:[{label:'查看异兽',command:bossCommand}]});
  const footer=[{label:'我的渔获',command:'/储物袋 渔获'},{label:'渔市',command:'/垂钓 渔市 灵鳞钱 1'},{label:'锦鲤赐福',command:'/垂钓 赐福 1'},{label:'礼包',command:'/垂钓 礼包'},{label:'设置',command:'/垂钓 设置'},{label:'帮助',command:'/垂钓 帮助'},{label:'沧澜钓仙会',command:'/垂钓 大赛'},{label:'垂钓奇遇',command:'/垂钓 奇遇'}];
  const {app}=await gameFixture(t,r=>businessEnvelope(r.bid,base({sections,footer})));
  const run=await app.runHandler(handler,app.events.privateMessage({text:'/垂钓',platform:'qq-bot'}));
  const view=delivered(run,hasBoss ? '首页·奇遇已触发' : '首页·未触发奇遇');
  assert.match(view.text,/等级：钓技 Lv.2/);
  assert.match(view.text,/收益周期：9分钟/);
  assert.match(view.text,/窝料：升灵散 · 余03:27/);
  assert.match(view.text,/杂获：3件[^\n]*‹查询›/);
  assert.match(view.text,/‹我的渔获›‹渔市›‹锦鲤赐福›\n‹礼包›‹设置›‹帮助›‹沧澜钓仙会›/);
  assert.ok(view.commands.includes('/垂钓 礼包'));
  assert.doesNotMatch(view.text,/水域异动|查看异兽/);
  assert.equal(view.commands.includes('/垂钓 奇遇'), false);
  assert.equal(view.commands.includes(bossCommand), hasBoss);
  assert.ok(view.commands.includes('/垂钓 赐福 1'));
  assert.ok(view.commands.includes('/垂钓 渔具'));
  const markdown=run.messages[0].nodes.find(node=>node.type==='Markdown');
  assert.ok(markdown?.type==='Markdown');
  const waterAt=markdown.value.findIndex(node=>node.type==='MD.text'&&node.value==='水域：炼气水域');
  assert.ok(waterAt >= 0);
  assert.deepEqual(markdown.value.slice(0,waterAt).filter(node=>node.type==='MD.button').map(node=>node.value), [
    ...(hasBoss ? ['‹垂钓奇遇›'] : [])
  ]);
  const statusAt=markdown.value.findIndex(node=>node.type==='MD.bold'&&node.value==='🎣持续垂钓中🎣');
  assert.ok(statusAt >= 0);
  const controls=markdown.value.slice(statusAt+1);
  assert.deepEqual(controls.filter(node=>node.type==='MD.button').slice(0,2).map(node=>[node.value,node.options?.data]), [
    ['‹结束垂钓›','/垂钓 收竿'], ['‹使用渔具›','/垂钓 渔具']
  ]);
  assert.match(view.text,/‹结束垂钓›[^\S\n]*\n[^\S\n]*‹使用渔具›/);
  assert.equal((JSON.stringify(run.messages[0].nodes).match(/"type":"MD.blockquote"/g)??[]).length,2);
});

test('升竿真实三组布局保留原编号与资源持有且确认按钮不改原引用',async t=>{
  const section=(lines:string[])=>({title:'',id:'',suffix:'',lines,actions:[]});
  const data=base({view:'rod-upgrade-preview',title:'升竿预览',sections:[section(['青竹灵竿 · 一阶 → 二阶','原竿编号：fr_0123456789abcdef0123456789abcdef']),section(['灵鳞钱：250 / 持有8,640','矿石精华：2 / 持有12','水灵砂：10 / 持有28']),section(['钓力阶数系数：1.00 → 1.15','需钓技 Lv.2  · 已满足','原竿编号保留','预览有效5分钟，确认后扣除上述资源。'])],confirmationRef:ref,operationId:'upgrade-user-layout',expiresAt:'2026-11-04T10:00:00Z',footer:[{label:'确认升阶',command:`/垂钓 确认 ${ref}`},{label:'取消',command:'/垂钓'}]});
  const {app}=await gameFixture(t,r=>businessEnvelope(r.bid,data));
  const view=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 升竿 fr_0123456789abcdef0123456789abcdef',platform:'qq-bot'})),'升竿·用户指定版');
  assert.match(view.text,/原竿编号：fr_0123456789abcdef0123456789abcdef/);
  assert.match(view.text,/矿石精华：2 \/ 持有12/);
  assert.match(view.text,/确认升阶/);
  assert.equal(view.commands.filter(cmd=>cmd===`/垂钓 确认 ${ref}`).length,1);
});

test('钓具页换竿只发送一次配置请求并展示当前竿重计时', async t => {
  const rodId = 'fr_0123456789abcdef0123456789abcdef';
  const command = `/垂钓 换竿 ${rodId}`;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, request.path.endsWith('fishing.configure')
    ? base({ view: 'receipt', title: '钓具已选择', sections: [{ title: '', id: '', suffix: '', lines: ['已换上照渊寻珍竿 · 一阶，当前竿重新计时。'], actions: [] }] })
    : base({ view: 'gear', title: '垂钓 · 钓具', sections: [{ title: '照渊寻珍竿', id: rodId, suffix: '', lines: [], actions: [{ label: '换竿', command }] }] })));
  const gear = delivered(await app.runHandler(handler, app.events.privateMessage({ text: '/垂钓 钓具 1', platform: 'qq-bot' })), '钓具·换竿入口');
  const switchCommand = gear.commands.find(cmd => cmd === command);

  assert.ok(switchCommand);
  const receipt = delivered(await app.runHandler(handler, app.events.privateMessage({ text: switchCommand, platform: 'qq-bot' })), '钓具·换竿结果');

  assert.match(receipt.text, /当前竿重新计时/);
  assert.equal(requests.length, 2);
  assert.ok(requests[1].path.endsWith('/fishing.configure'));
  assert.deepEqual(requests[1].body.arguments, { kind: 'rod-switch', rodId });
});

test('渔市旧事实兼容时仅显示五分类导航且100晶仍走原兑换预览',async t=>{
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,base({view:'shop',title:'渔市 · 灵鳞钱',sections:[{title:'',id:'',suffix:'',lines:['余额：8,640钱'],actions:[]},{title:'',id:'',suffix:'',lines:['灵晶 ×100 · 1000钱','日限购 2 / 2'],actions:[{label:'购买',command:'/垂钓 兑换 灵晶 100'}]},{title:'',id:'',suffix:'',lines:['聚鳞散 ×1 · 1000钱','本周限购 1 / 1','周期×0.90，每份持续6小时','生效期间鱼90%、杂获10%'],actions:[{label:'购买',command:'/垂钓 购买 coin chum:basic 1'}]}],footer:[...['灵鳞钱','灵石','灵晶','道晶'].map(label=>({label,command:`/垂钓 渔市 ${label} 1`})),{label:'礼包',command:'/垂钓 礼包'},{label:'返回垂钓',command:'/垂钓'}]})));
  const view=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 渔市',platform:'qq-bot'})),'渔市·用户指定版');
  assert.match(view.text,/日限购 2 \/ 2/);
  assert.match(view.text,/聚鳞散 ×1 · 1000钱/);
  assert.match(view.text,/本周限购 1 \/ 1/);
  assert.doesNotMatch(view.text,/聚鳞散 ×1 · 3钱/);
  assert.ok(view.commands.includes('/垂钓 购买 coin chum:basic 1'));
  assert.ok(view.text.indexOf('余额：')<view.text.indexOf('灵晶 ×100'));
  assert.ok(view.commands.includes('/垂钓 兑换 灵晶 100'));
  assert.ok(view.commands.includes('/垂钓 渔市 bait 1'));
  assert.ok(view.commands.includes('/垂钓 渔市 material 1'));
  assert.ok(!view.commands.includes('/垂钓 渔市 灵鳞钱 1'));
  assert.deepEqual(parseFishingCommand('/垂钓 兑换 灵晶 100'),{operation:'fishing.preview',input:{kind:'cashout',currency:'crystal',quantity:100}});
  assert.deepEqual(requests[0].body.arguments,{view:'shop',shopCategory:'bait',page:1});
});

test('礼包支付只私聊并复用原收银台订单，不在群聊建立订单',async t=>{
  t.mock.method(ImageCache.prototype, 'getOrCreate', async () => 'https://offline.example.test/fishing-pay.png');
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,{order:{orderNo:'FP20261104test',payAmount:600,status:'PENDING'},packageName:'稳如老狗',payUrl:'https://pay.example.test/fishing-original'}));
  const result=await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 礼包购买 initial_steady',platform:'qq-bot'}));
  delivered(result,'礼包支付',2);
  const view=inspectMessage(result.messages[0].nodes);
  assert.match(view.text,/FP20261104test/);
  assert.ok(view.commands.includes('/查询充值订单 FP20261104test'));
  assert.equal(requests[0].path,'/api/v2/robot/business/fishing.pack-checkout');
  assert.deepEqual(requests[0].body.arguments,{sku:'initial_steady'});
  await app.runHandler(handler,app.events.groupMessage({text:'/垂钓 礼包购买 initial_steady',platform:'qq-bot'}));
  assert.equal(requests.length,1);
});

test('锦鲤赐福页面保留分类和星级，默认预览仅传鱼种不自动献鱼',async t=>{
  const labels=['凡物','炼气','筑基'];
  const tabs=[0].map(from=>({title:'',id:'',suffix:'',lines:[],actions:labels.slice(from,from+4).map((label,i)=>({label,command:`/垂钓 赐福 ${from+i}`}))}));
  const fish=[['铁鳞鲫','fishing_r2_a','⭐⭐→⭐⭐⭐','闭关修为 +2% → 3%','放生30条'],['金须鲤','fishing_r2_b','⭐→⭐⭐','主线修为 +1% → 2%','放生15条'],['灵纹鳟','fishing_r2_c','未解锁→⭐','秘境修为 +0% → 1%','放生3条'],['寒玉鲈','fishing_r2_d','⭐→⭐⭐','比试、打劫修为 +1% → 2%','放生9条'],['玄甲鱼王','fishing_r2_e','⭐⭐⭐ · 已满星','全部修为 +3%','']].map(([name,id,stars,bonus,label])=>({title:name,id:'',suffix:'',lines:[stars,bonus],actions:label?[{label,command:`/垂钓 赐福预览 ${id}`}]:[]}));
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,base({view:'blessing',title:'锦鲤赐福 · 筑基',sections:[{title:'',id:'',suffix:'',lines:['放归生灵，获取修为赐福。'],actions:[]},...tabs,...fish],footer:[{label:'查看渔获',command:'/垂钓 渔获 1'},{label:'返回垂钓',command:'/垂钓'}]})));
  const view=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 赐福',platform:'qq-bot'})),'锦鲤赐福');
  assert.match(view.text,/⭐⭐→⭐⭐⭐/);
  for(const expected of ['闭关修为 +2% → 3%','主线修为 +1% → 2%','秘境修为 +0% → 1%','放生30条','放生15条','放生3条','放生9条'])assert.ok(view.text.includes(expected));
  assert.doesNotMatch(view.text,/丹药修为/);
  assert.ok(view.commands.includes('/垂钓 赐福 0'));
  assert.ok(view.commands.includes('/垂钓 赐福 2'));
  assert.ok(!view.commands.includes('/垂钓 赐福 3'));
  assert.ok(!view.commands.includes('/垂钓 赐福 9'));
  assert.doesNotMatch(view.text,/金丹|元婴|化神|洞虚|合体|大乘/);
  assert.ok(view.commands.includes('/垂钓 赐福预览 fishing_r2_b'));
  assert.deepEqual(parseFishingCommand('/垂钓 赐福预览 fishing_r2_b'),{operation:'fishing.preview',input:{kind:'blessing-unlock',speciesId:'fishing_r2_b'}});
  assert.deepEqual(requests[0].body.arguments,{view:'blessing'});
  assert.deepEqual(parseFishingCommand('/垂钓 赐福 0'),{operation:'fishing.query',input:{view:'blessing',blessingRealm:0}});
  assert.deepEqual(parseFishingCommand('/垂钓 赐福 凡物'),{operation:'fishing.query',input:{view:'blessing',blessingRealm:0}});
});

test('垂钓礼包到账仅使用原回执，保留精确原竿和专属奖励',()=>{
  const raw={orderNo:'FP20261104test',packageRewards:{spiritMilk:0,spiritStone:0,spiritCrystal:0,items:[],equipments:[],skills:[]},bonusSpiritMilk:0,vipUpgrade:null,newcomerDayGranted:null,monthCardExtended:false,seclusionPassActivated:false,fishingPack:{sku:'initial_steady',name:'稳如老狗',orderNo:'FP20261104test',rodIds:['fr_original'],coinGrant:0,items:[{key:'bait:plain',itemId:9001,name:'素灵饵',quantity:20,held:20}]}};
  assert.deepEqual(parseBackendNormalPaymentSettlement(raw).fishingPack,raw.fishingPack);
  assert.throws(()=>parseBackendNormalPaymentSettlement({...raw,fishingPack:{...raw.fishingPack,orderNo:'other'}}));
});

test('设置仅备用和双推送，partial直接保存不先取得确认预览',async t=>{
  const section=(title:string,lines:string[],actions:{label:string;command:string}[]=[])=>({title,id:'',suffix:'',lines,actions});
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,r.path.endsWith('fishing.configure')?base({view:'receipt',title:'垂钓设置已保存',sections:[section('',['备用顺序已清空。'])]}):immediateViews.cases.settings));
  const page=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 设置',platform:'qq-bot'})),'垂钓设置');
  assert.match(page.text,/备用鱼饵/);
  assert.match(page.text,/引珍饵 → 唤王饵/);
  assert.ok(!/自动换饵|持续打窝|打窝设置|时长/.test(page.text));
  assert.deepEqual(requests[0].body.arguments,{view:'settings'});
  const saved=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 设置 饵序 清空',platform:'qq-bot'})),'备用直接保存');
  assert.deepEqual(requests[1].body.arguments,{kind:'settings',settings:{baitOrder:[]}});
  assert.ok(!saved.commands.some(command=>command.startsWith('/垂钓 确认 ')));
  assert.equal(requests.length,2);assert.ok(requests[1].path.endsWith('fishing.configure'));
  assert.deepEqual(parseFishingCommand('/垂钓 设置 窝料 聚鳞散 自动'),{operation:'fishing.configure',input:{kind:'settings',settings:{chumType:'basic',chumTier:0}}});
  assert.deepEqual(parseFishingCommand('/垂钓 设置 饵序 聚灵饵 素灵饵 唤王饵'),{operation:'fishing.configure',input:{kind:'settings',settings:{baitOrder:['realm','plain','king']}}});
  assert.deepEqual(parseFishingCommand('/垂钓 开钓 2 6 fr_owned 聚灵饵 72'),{operation:'fishing.preview',input:{kind:'start',waterLevel:2,hours:6,rodId:'fr_owned',baitType:'realm',baitCount:72}});
});

for(const command of ['/垂钓 设置 饵序 素灵饵 素灵饵','/垂钓 设置 饵序 未知饵','/垂钓 设置 窝料 未知散 自动','/垂钓 设置 阶位 10','/垂钓 设置 持续打窝 自动']){
  test(`设置损坏参数不请求后端：${command}`,async t=>{
    const {app,requests}=await gameFixture(t,()=>{throw new Error('invalid settings must not request');});
    delivered(await app.runHandler(handler,app.events.privateMessage({text:command,platform:'qq-bot'})),command);
    assert.equal(requests.length,0);
  });
}

test('本次自动预算窝料及显式无窝保留零，空偏好交服务端合并校验',async t=>{
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,r.path.endsWith('fishing.configure')?base({view:'receipt',title:'垂钓设置已保存'}):base({view:'confirmation',title:'开钓预览',confirmationRef:ref,operationId:'automatic-chum-original',expiresAt:'2026-11-04T16:00:00Z'})));
  for(const command of ['/垂钓 开钓 2 6 fr_owned 素灵饵 40 聚鳞散 0','/垂钓 开钓 2 6 fr_owned 素灵饵 40 无窝 0','/垂钓 设置 饵序 清空']){
    delivered(await app.runHandler(handler,app.events.privateMessage({text:command,platform:'qq-bot'})),command);
  }
  assert.deepEqual(requests[0].body.arguments,{kind:'start',waterLevel:2,hours:6,rodId:'fr_owned',baitType:'plain',baitCount:40,chumType:'basic',chumCount:0,chumTier:0});
  assert.deepEqual(requests[1].body.arguments,{kind:'start',waterLevel:2,hours:6,rodId:'fr_owned',baitType:'plain',baitCount:40,chumType:'none',chumCount:0,chumTier:0});
  assert.deepEqual(requests[2].body.arguments,{kind:'settings',settings:{baitOrder:[]}});
  assert.ok(requests[2].path.endsWith('fishing.configure'));
});

test('捕灵网仅预览默认或指定水域，原引用确认不重查新配置',async t=>{
  const sections=[{title:'捕灵网',id:'',suffix:'',lines:['可用：2张','本次水域：筑基水域','每次耗1张，直接获得两小时渔获，鱼类控鱼／战斗必成。','不看竿／饵加成，不消耗鱼饵。','仅虚拟消耗2小时窝效，不提前普通收杆时间。'],actions:[{label:'使用预览',command:'/垂钓 用网'}]}];
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,r.path.endsWith('fishing.preview')?base({view:'confirmation',title:'捕灵网使用预览',sections:[{title:'捕灵网',id:'',suffix:'',lines:['水域：筑基','消耗：捕灵网1张','鱼类必得，不耗鱼饵','仅消耗两小时窝料时长，不提前普通收竿时间。'],actions:[]}],confirmationRef:ref,operationId:'net-original',expiresAt:'2026-11-04T19:00:00Z'}):r.path.endsWith('fishing.confirm')?base({view:'receipt',title:'捕灵网结算完成'}):base({view:'tools',title:'垂钓 · 使用渔具',sections,footer:[{label:'渔市',command:'/垂钓 渔市 buy net 1'},{label:'返回垂钓',command:'/垂钓'}]})));
  const page=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 渔具',platform:'qq-bot'})),'使用渔具');
  assert.match(page.text,/可用：2张/);
  assert.match(page.text,/每次耗1张，直接获得两小时渔获，鱼类控鱼／战斗必成。/);
  assert.deepEqual(page.commands,['/垂钓 用网','/垂钓 渔市 buy net 1','/垂钓',...defaultBarCommands]);
  assert.deepEqual(requests[0].body.arguments,{view:'tools',waterLevel:0});
  const preview=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 用网',platform:'qq-bot'})),'捕灵网预览');
  assert.deepEqual(requests[1].body.arguments,{kind:'use-net',waterLevel:0,quantity:1});
  const command=preview.commands.find(command=>command.startsWith('/垂钓 确认 '))!;
  delivered(await app.runHandler(handler,app.events.privateMessage({text:command,platform:'qq-bot'})),command);
  assert.deepEqual(requests[2].body.arguments,{ref});
  assert.deepEqual(parseFishingCommand('/垂钓 用网 2'),{operation:'fishing.preview',input:{kind:'use-net',waterLevel:2,quantity:1}});
});

test('稀有鱼与鱼王推送独立patch即时设置，默认关闭不自动发送通知',async t=>{
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,base({view:'receipt',title:'消息推送设置已保存',sections:[{title:'消息推送',id:'',suffix:'',lines:['稀有鱼：开启（胜败均通知）','鱼王：关闭','即时生效，仅影响推送。'],actions:[]}]})));
  delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 设置 稀有通知 开',platform:'qq-bot'})),'稀有鱼推送保存');
  delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 设置 鱼王通知 关',platform:'qq-bot'})),'鱼王推送保存');
  assert.deepEqual(requests.map(r=>r.body.arguments),[{kind:'settings',settings:{pushRareFish:true}},{kind:'settings',settings:{pushFishKing:false}}]);
  assert.ok(requests.every(r=>r.path.endsWith('fishing.configure')));
});

test('通知战报完整编号进单次原结果，数字仍是历史页码',async t=>{
  const castId='fc_'+ 'a'.repeat(32);
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,base({view:'cast',title:'垂钓 · 本次战报',sections:[{title:'寒玉鲈',id:castId,suffix:'',lines:['种类：渔获','境界：筑基','重量：1.840 kg','结果：战败，未获得鱼','回合：3'],actions:[]}],footer:[{label:'查看渔获',command:'/垂钓 渔获 1'},{label:'返回垂钓',command:'/垂钓'}]})));
  const view=delivered(await app.runHandler(handler,app.events.privateMessage({text:`/垂钓 战报 ${castId}`,platform:'qq-bot'})),'通知战报详情');
  assert.match(view.text,/战败，未获得鱼/);
  assert.deepEqual(requests[0].body.arguments,{view:'cast',castId});
  assert.deepEqual(parseFishingCommand('/垂钓 战报 2'),{operation:'fishing.query',input:{view:'history',page:2}});
  const malformed=await app.runHandler(handler,app.events.privateMessage({text:`/垂钓 战报 ${castId.slice(0,-1)}`,platform:'qq-bot'}));
  delivered(malformed,'损坏战报编号');
  assert.equal(requests.length,1);
});

test('本次渔获的查询打开原会话记录并可翻阅单竿战报', async t => {
  const sessionId = 'fs_' + 'a'.repeat(32);
  const castId = 'fc_' + 'b'.repeat(32);
  const historyCommand = `/垂钓 渔获记录 1 ${sessionId}`;
  const castCommand = `/垂钓 战报 ${castId}`;
  const section = (title: string, lines: string[], actions: FishingView['footer'] = []) => ({ title, id: '', suffix: '', lines, actions });
  const views = [
    base({ sections: [
      section('', ['水域：炼气水域']),
      section('', ['青竹灵竿']),
      section('', ['本次渔获：1尾', '杂获：1件'], [{ label: '查询', command: historyCommand }, { label: '查询', command: '/垂钓 杂获 1' }]),
      section('上古龙鲤', ['水域异动，上古龙鲤现身！']),
      section('', ['……持续垂钓中……'], [{ label: '收杆', command: '/垂钓 收竿' }])
    ], footer: [{ label: '我的渔获', command: '/储物袋 渔获' }] }),
    base({ view: 'history', title: '垂钓 · 本次渔获记录', sections: [section('碧鳞鱼王', ['重量：10.856 kg', '结果：战胜，已获鱼'], [{ label: '查看战报', command: castCommand }])], nav: { page: 1, totalPages: 2, total: 6, command: `/垂钓 渔获记录 {page} ${sessionId}` } }),
    base({ view: 'cast', title: '垂钓 · 本次战报', sections: [section('碧鳞鱼王', ['结果：战胜，已获得鱼']), section('战斗经过', ['第1回合：清风 使用 御水诀'])], nav: { page: 1, totalPages: 2, total: 14, command: `${castCommand} {page}` } }),
    base({ view: 'cast', title: '垂钓 · 本次战报', sections: [section('战斗经过', ['第14回合：清风 使用 御水诀'])] })
  ];
  let index = 0;
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, views[index++]));
  const open = async (text: string) => delivered(await app.runHandler(handler, app.events.privateMessage({ text, platform: 'qq-bot' })), text);
  const home = await open('/垂钓');
  assert.ok(home.commands.includes(historyCommand));
  assert.ok(home.commands.includes('/储物袋 渔获'));
  assert.match(home.text, /本次渔获：1尾[^\n]*‹查询›/);
  assert.match(home.text, /杂获：1件[^\n]*‹查询›/);
  assert.ok((await open(historyCommand)).commands.includes(castCommand));
  assert.ok((await open(castCommand)).commands.includes(`${castCommand} 2`));
  assert.match((await open(`${castCommand} 2`)).text, /第14回合/);
  assert.deepEqual(requests.map(r => r.body.arguments), [
    { view: 'overview' },
    { view: 'history', sku: 'fish', page: 1, sessionId },
    { view: 'cast', castId },
    { view: 'cast', castId, page: 2 }
  ]);
});

test('渔市鱼饵的灵鳞钱和灵石报价通过手动蓝链提交原商品', async t => {
  const coinCommand = '/垂钓 购买 灵鳞钱 bait:steady 1';
  const stoneCommand = '/垂钓 购买 灵石 bait:steady 1';
  const { app, requests } = await gameFixture(t, request => {
    if (request.path.endsWith('/fishing.query')) {
      return businessEnvelope(request.bid, base({
        view: 'shop',
        title: '渔市',
        sections: [
          { title: '', id: '', suffix: '', lines: ['余额：200灵鳞钱、1000灵石'], actions: [] },
          {
            title: '定鳞饵', id: '', suffix: '',
            lines: ['10灵鳞钱 · 每日限购100份', '100灵石 · 不限购'],
            actions: [
              { label: '用灵鳞钱购买', command: coinCommand },
              { label: '用灵石购买', command: stoneCommand }
            ]
          }
        ]
      }));
    }
    assert.ok(request.path.endsWith('/fishing.purchase'));
    return businessEnvelope(request.bid, base({ view: 'shop-purchase-receipt', title: '渔市 · 购买完成' }));
  });
  const send = async (command: string) => {
    const event = app.events.privateMessage({ text: command, platform: 'qq-bot' });
    return delivered(await app.runHandler(handler, event), command);
  };
  const page = await send('/渔市 饵料');
  assert.match(page.text, /10灵鳞钱 · 每日限购100份/);
  assert.match(page.text, /100灵石 · 不限购/);
  assert.equal(requests.length, 1);
  for (const command of [coinCommand, stoneCommand]) {
    assert.ok(page.commands.includes(command));
    await send(command);
  }
  for (const currency of ['灵晶', '道晶']) {
    const view = await send(`/垂钓 购买 ${currency} bait:steady 1`);
    assert.match(view.text, /鱼饵可用灵鳞钱或灵石购买/);
  }
  assert.deepEqual(requests.slice(1).map(request => request.body.arguments), [
    { kind: 'purchase', sku: 'bait:steady', quantity: 1, currency: 'coin' },
    { kind: 'purchase', sku: 'bait:steady', quantity: 1, currency: 'stone' }
  ]);
});

test('当前打窝按原始份数直接执行，同种加时异种替换不经用户确认',async t=>{
  const section=(title:string,lines:string[],actions:{label:string;command:string}[]=[])=>({title,id:'',suffix:'',lines,actions});
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,r.path.endsWith('fishing.configure')?base({view:'receipt',title:'打窝完成',sections:[section('本次打窝',['消耗：引珍散7份','新增时长：42小时','旧剩余2小时效果已替换。'])]}):base({view:'chum',title:'垂钓 · 当前打窝',sections:[section('',['当前窝效：聚鳞散 · 剩余2小时','所有鱼塘每份固定6小时；窝料不分等级。','同种加时，异种直接替换旧效果。']),section('引珍散',['可用：12份','7份为42小时','生效期间鱼90%、杂获10%'],[{label:'打窝·7份',command:'/垂钓 打窝 引珍散 7'}])],footer:[{label:'持续策略',command:'/垂钓 设置'},{label:'返回垂钓',command:'/垂钓'}]})));
  const page=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 打窝',platform:'qq-bot'})),'当前打窝');
  assert.match(page.text,/每份固定6小时/);
  assert.deepEqual(requests[0].body.arguments,{view:'chum'});
  const result=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 打窝 引珍散 7',platform:'qq-bot'})),'直接打窝');
  assert.match(result.text,/旧剩余2小时效果已替换/);
  assert.match(result.text,/新增时长：42小时/);
  assert.deepEqual(requests[1].body.arguments,{kind:'use-chum',chumType:'attract',quantity:7});
  assert.ok(requests[1].path.endsWith('fishing.configure'));
  assert.ok(!result.commands.some(value=>value.startsWith('/垂钓 确认 ')));
  assert.equal(requests.length,2);
  assert.deepEqual(parseFishingCommand('/垂钓 购买 coin chum:basic 1'),{operation:'fishing.purchase',input:{kind:'purchase',sku:'chum:basic',quantity:1,currency:'coin'}});
  assert.ok('error' in parseFishingCommand('/垂钓 购买 coin chum:basic:4 1')!);
  assert.ok('error' in parseFishingCommand('/垂钓 设置 窝料 聚鳞散 4')!);
});

test('三专材查询与回收走原预览确认，矿石精华不能进入回收入口',async t=>{
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,r.path.endsWith('fishing.preview')?base({view:'confirmation',title:'材料回收预览',sections:[{title:'水灵砂',id:'',suffix:'',lines:['回收：10份 / 可用28份','单价：5灵鳞钱，不享VIP折扣','获得：50灵鳞钱'],actions:[]}],confirmationRef:ref,operationId:'material-original',expiresAt:'2026-11-04T19:00:00Z'}):r.path.endsWith('fishing.confirm')?base({view:'receipt',title:'材料回收完成'}):base({view:'materials',title:'垂钓 · 专材回收',sections:[{title:'水灵砂',id:'',suffix:'',lines:['可用：28份','系统回收：5钱/份'],actions:[{label:'选择数量',command:'/垂钓 回收材料 水灵砂'}]}]})));
  delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 材料',platform:'qq-bot'})),'专材回收列表');
  delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 回收材料 水灵砂',platform:'qq-bot'})),'专材回收数量');
  const preview=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 回收材料 水灵砂 10',platform:'qq-bot'})),'专材回收预览');
  assert.match(preview.text,/获得：50灵鳞钱/);
  assert.deepEqual(requests.slice(0,3).map(r=>r.body.arguments),[{view:'materials'},{view:'materials',sku:'material:water_sand'},{kind:'sell-material',sku:'material:water_sand',quantity:10}]);
  const command=preview.commands.find(cmd=>cmd.startsWith('/垂钓 确认 '))!;
  delivered(await app.runHandler(handler,app.events.privateMessage({text:command,platform:'qq-bot'})),command);
  assert.deepEqual(requests[3].body.arguments,{ref});
  const before=requests.length;
  delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 回收材料 矿石精华 1',platform:'qq-bot'})),'矿石不可回收');
  assert.equal(requests.length,before);
  assert.deepEqual(parseFishingCommand('/垂钓 兑换 灵石 100'),{operation:'fishing.preview',input:{kind:'cashout',currency:'stone',quantity:100}});
});

test('渔市单排五分类合并多币按钮，分类分页及旧币页入口兼容',async t=>{
  const navRows=[['bait','chum','rod','net','material'].map((category,i)=>({label:['饵料','窝料','钓具','渔具','素材'][i],command:`/垂钓 渔市 ${category} 1`}))];
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,base({view:'shop',title:'渔市 · 窝料',navRows,sections:[{title:'',id:'',suffix:'',lines:['余额：8,640灵鳞钱','灵石200,000 · 灵晶2,000 · 道晶20'],actions:[]},{title:'聚鳞散',id:'',suffix:'',lines:['每份固定6小时，生效期间鱼90%、杂获10%。','灵鳞钱：1000 / 1份 · 本周剩余1 / 1份','灵晶：200 / 1份 · 本周剩余1 / 1份','道晶：5 / 1份 · 不限量'],actions:[{label:'灵鳞钱购买',command:'/垂钓 购买 coin chum:basic 1'},{label:'灵晶购买',command:'/垂钓 购买 crystal chum:basic 1'},{label:'道晶购买',command:'/垂钓 购买 dao chum:basic 1'}]}],nav:{page:1,totalPages:2,total:6,command:'/垂钓 渔市 chum {page}'},footer:[{label:'礼包',command:'/垂钓 礼包'},{label:'返回垂钓',command:'/垂钓'}]})));
  const page=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/渔市 窝料',platform:'qq-bot'})),'渔市单排五分类');
  assert.deepEqual(requests[0].body.arguments,{view:'shop',shopCategory:'chum',page:1});
  assert.match(page.text,/每份固定6小时/);
  for(const category of ['bait','chum','rod','net','material'])assert.ok(page.commands.includes(`/垂钓 渔市 ${category} 1`));
  for(const currency of ['coin','crystal','dao'])assert.ok(page.commands.includes(`/垂钓 购买 ${currency} chum:basic 1`));
  assert.ok(page.commands.includes('/垂钓 渔市 chum 2'));
  assert.ok(!page.commands.some(command=>/^\/垂钓 渔市 (coin|stone|crystal|dao|all)( |$)/.test(command)));
  assert.deepEqual(parseFishingCommand('/渔市 素材 2'),{operation:'fishing.query',input:{view:'shop',shopCategory:'material',page:2}});
  assert.deepEqual(parseFishingCommand('/渔市 灵石 素材 2'),{operation:'fishing.query',input:{view:'shop',currency:'stone',shopCategory:'material',page:2}});
  assert.deepEqual(parseFishingCommand('/渔市 灵晶 2'),{operation:'fishing.query',input:{view:'shop',currency:'crystal',page:2}});
});

test('渔市买卖切换到本人鱼种详情，区间kg精确转克并复用原确认',async t=>{
  const catchId='ff_'+'b'.repeat(32);
  const speciesId='fishing_r2_b';
  const section=(title:string,lines:string[],actions:{label:string;command:string}[]=[])=>({title,id:'',suffix:'',lines,actions});
  const {app,requests}=await gameFixture(t,r=>{
    const input=r.body.arguments as Record<string,unknown>;
    if(r.path.endsWith('fishing.preview'))return businessEnvelope(r.bid,base({view:'confirmation',title:'重量区间出售预览',confirmationRef:ref,operationId:'range-original',expiresAt:'2026-11-04T23:00:00+08:00',sections:[section('已选渔获',[`${catchId} · 1.840kg`,'重量区间：0.000～2.123kg（含边界）','共1尾，锁定、上架和待入袋不参与。'])],footer:[{label:'确认出售',command:`/垂钓 确认 ${ref}`},{label:'取消',command:'/垂钓 渔市 sell fish 1'}]}));
    if(r.path.endsWith('fishing.confirm'))return businessEnvelope(r.bid,base({view:'receipt',title:'鱼类出售完成',operationId:'range-original',sections:[section('已出售',[`${catchId} · 1.840kg`,'原操作已结算，不会重新选鱼。'])]}));
    if(input.view==='instances')return businessEnvelope(r.bid,base({view:'instances',title:'金须鲤 · 筑基',sections:[section('金须鲤',['重量：1.840 kg'],[{label:'详情',command:`/垂钓 鱼 ${catchId} 1 1`}])]}));
    if(input.view==='sell-range')return businessEnvelope(r.bid,base({view:'sell-range',title:'鱼类出售 · 重量区间',sections:[section('', ['请输入kg上下限，最多3位小数，包含两端。'],[{label:'填写重量区间',command:'/垂钓 区间售鱼 0.000 1.000'}])]}));
    return businessEnvelope(r.bid,base({view:'shop',title:'渔市 · 出售鱼类',navRows:[[{label:'转为购买',command:'/垂钓 渔市 buy bait 1'}],[{label:'鱼类',command:'/垂钓 渔市 sell fish 1'},{label:'素材',command:'/垂钓 渔市 sell material 1'}]],sections:[section('', ['余额：8,640灵鳞钱','灵石20,000 · 灵晶2,000 · 道晶20']),section('', ['预览本次选中鱼种数量与总价。'],[{label:'按重量区间出售',command:'/垂钓 区间售鱼'}]),section('金须鲤',['境界：筑基','持有2尾'],[{label:'查看详情',command:`/垂钓 鱼种 ${speciesId} 1 1`}])],footer:[{label:'返回垂钓',command:'/垂钓'}]}));
  });
  const sell=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/渔市 出售 鱼类',platform:'qq-bot'})),'出售鱼类');
  assert.deepEqual(requests[0].body.arguments,{view:'shop',shopMode:'sell',shopCategory:'fish',page:1});
  assert.ok(sell.text.indexOf('道晶20')<sell.text.indexOf('转为购买'));
  assert.ok(sell.commands.includes(`/垂钓 鱼种 ${speciesId} 1 1`));
  assert.ok(!sell.commands.some(command=>command.startsWith('/垂钓 售鱼')));
  const bag=delivered(await app.runHandler(handler,app.events.privateMessage({text:`/垂钓 鱼种 ${speciesId} 1 1`,platform:'qq-bot'})),'背包鱼种');
  assert.ok(bag.commands.includes(`/垂钓 鱼 ${catchId} 1 1`));
  delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 区间售鱼',platform:'qq-bot'})),'区间引导');
  const preview=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 区间售鱼 0.000 2.123 fishing_r2_b',platform:'qq-bot'})),'区间预览');
  assert.deepEqual(requests.at(-1)?.body.arguments,{kind:'sell-fish-range',minWeightG:0,maxWeightG:2123,speciesId});
  assert.match(preview.text,/ff_b{32}/);
  for(let i=0;i<2;i++)delivered(await app.runHandler(handler,app.events.privateMessage({text:`/垂钓 确认 ${ref}`,platform:'qq-bot'})),'原区间确认');
  assert.deepEqual(requests.slice(-2).map(request=>request.body.arguments),[{ref},{ref}]);
  assert.deepEqual(parseFishingCommand('/渔市 购买 素材'),{operation:'fishing.query',input:{view:'shop',shopMode:'buy',shopCategory:'material',page:1}});
  assert.deepEqual(parseFishingCommand('/垂钓 区间售鱼 fishing_r2_b'),{operation:'fishing.query',input:{view:'sell-range',speciesId}});
});

test('重量区间拒绝舍入、科学计数、逆序和不安全克数',()=>{
  assert.equal(fishingWeightGrams('0.000'),0);
  assert.equal(fishingWeightGrams('1.001'),1001);
  assert.equal(fishingWeightGrams('9007199254740.991'),Number.MAX_SAFE_INTEGER);
  for(const value of ['1.0001','1e3','-1','NaN','.5','1.','01.2','9007199254740.992'])assert.equal(fishingWeightGrams(value),undefined,value);
  for(const command of ['/垂钓 区间售鱼 2 1','/垂钓 区间售鱼 1.2345 2','/垂钓 区间售鱼 1e3 2','/垂钓 区间售鱼 -1 2'])assert.ok('error' in parseFishingCommand(command)!,command);
});

for(const mode of ['buy','sell'] as const)test(`渔市旧买页和出售素材页保留各自入口：${mode}`,async t=>{
  const label=mode==='buy'?'饵料':'素材';
  const toggle=mode==='buy'?'转为出售':'转为购买';
  const command=mode==='buy'?'/垂钓 渔市 sell fish 1':'/垂钓 渔市 buy bait 1';
  const category=mode==='buy'?'bait':'material';
  const dto=base({view:'shop',title:`渔市 · ${label}`,navRows:[[{label:toggle,command}],[{label,command:`/垂钓 渔市 ${mode} ${category} 1`}]],sections:[{title:'',id:'',suffix:'',lines:['余额：8,640灵鳞钱','灵石20,000 · 灵晶2,000 · 道晶20'],actions:[]},{title:'示例商品',id:'',suffix:'',lines:['原商品事实不变'],actions:[]}],footer:[{label:'返回垂钓',command:'/垂钓'}]});
  const {app}=await gameFixture(t,r=>businessEnvelope(r.bid,dto));
  const result=delivered(await app.runHandler(handler,app.events.privateMessage({text:`/垂钓 渔市 ${mode} ${category} 1`,platform:'qq-bot'})),'渔市精确顺序');
  const lineOrder = mode === 'buy'
    ? ['余额：8,640灵鳞钱', '出售渔获', '灵石20,000', '灵晶2,000', '道晶20']
    : ['余额：8,640灵鳞钱', '灵石20,000', '灵晶2,000', '道晶20', '转为购买'];
  const positions=[result.text.indexOf(`渔市 · ${label}`),...lineOrder.map(line=>result.text.indexOf(line)),result.text.lastIndexOf(label),result.text.indexOf('示例商品')];
  assert.ok(positions.every((value,index)=>value>=0&&(index===0||value>positions[index-1])),JSON.stringify({mode,positions,text:result.text}));
  if (mode === 'buy') {
    assert.ok(result.commands.includes('/储物袋 渔获'));
    assert.ok(!result.commands.includes(command));
  } else {
    assert.ok(result.commands.includes(command));
    assert.doesNotMatch(result.text, /出售渔获/);
  }
});

test('渔市窝料首个引用块并排余额和出售渔获，类别、商品及分页保持原样',async t=>{
  const categoryTabs = ['饵料', '窝料', '钓具', '渔具', '素材'].map((label, index) => ({ label, command: `/垂钓 渔市 buy ${['bait', 'chum', 'rod', 'net', 'material'][index]} 1` }));
  const coin = '灵鳞钱104';
  const otherBalances = '灵石20,000 · 灵晶2,000 · 道晶20';
  const price = '灵鳞钱：1,000 /1份 · 本周限购1/1';
  const buy = '/垂钓 购买 coin chum:basic 1';
  const dto = base({ view: 'shop', title: '渔市 · 窝料', navRows: [[{ label: '转为出售', command: '/储物袋 渔获' }], categoryTabs],
    sections: [
      { title: '', id: '', suffix: '', lines: [coin, otherBalances], actions: [] },
      { title: '聚鳞散', id: '', suffix: '', lines: ['每份持续6小时 · 周期×0.9', price], actions: [{ label: '灵鳞钱购买', command: buy }] }
    ],
    nav: { page: 1, totalPages: 2, total: 6, command: '/垂钓 渔市 buy chum {page}' },
    footer: [{ label: '礼包', command: '/垂钓 礼包' }, { label: '返回垂钓', command: '/垂钓' }]
  });
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, dto));
  const run = await app.runHandler(handler, app.events.privateMessage({ text: '/垂钓 渔市 窝料', platform: 'qq-bot' }));
  const view = delivered(run, '渔市窝料 · 余额和出售渔获');
  const markdown = run.messages[0].nodes.find(node => node.type === 'Markdown');

  assert.ok(markdown && Array.isArray(markdown.value));
  const [balance, product] = markdown.value.filter(node => node.type === 'MD.blockquote');

  assert.ok(balance && Array.isArray(balance.value));
  assert.deepEqual(balance.value.filter(node => node.type !== 'MD.text' || node.value !== ' ').map(node => [node.type, 'value' in node ? node.value : undefined]), [
    ['MD.text', coin], ['MD.button', '‹出售渔获›'], ['MD.newline', false], ['MD.text', otherBalances]
  ]);
  const sale = balance.value.find(node => node.type === 'MD.button');

  assert.equal(sale?.options?.data, '/储物袋 渔获');
  assert.ok(product && Array.isArray(product.value));
  assert.ok(product.value.some(node => node.type === 'MD.bold' && node.value === '【1】聚鳞散'));
  assert.ok(product.value.some(node => node.type === 'MD.text' && node.value === price));
  assert.deepEqual(view.commands.slice(0, 7), ['/储物袋 渔获', ...categoryTabs.map(tab => tab.command), buy]);
  assert.ok(view.commands.includes('/垂钓 渔市 buy chum 2'));
  const bar = run.messages[0].nodes.find(node => node.type === 'BT.group');

  assert.ok(bar?.type === 'BT.group');
  assert.deepEqual(bar.value.map(row => row.value.map(button => [button.value, button.options?.data])), [
    ['我', '战', '本', '动', '店'].map((label, index) => [label, defaultBarCommands[index]])
  ]);
  assert.deepEqual(requests[0].body.arguments, { view: 'shop', shopCategory: 'chum', page: 1 });
});

test('仅给缺入口的垂钓子页补返回，保留有原上下文的返回和售鱼底栏',async t=>{
  const defaultFooter = [{ label: '垂钓', command: '/垂钓' }, { label: '渔获', command: '/垂钓 渔获 1' }];
  const home = '/垂钓';
  const inventory = '/储物袋 渔获';
  const { app } = await gameFixture(t, request => {
    const { view } = request.body.arguments as { view: string };
    const footer = view === 'start' ? defaultFooter.slice(1) : defaultFooter;

    return businessEnvelope(request.bid, base({ view, title: '垂钓子页', sections: [], footer }));
  });
  for (const [view, command, target] of [
    ['start', '/垂钓 开钓配置 fr_test', home], ['gear', '/垂钓 钓具', home], ['history', '/垂钓 渔获记录', home],
    ['help', '/垂钓 帮助', home], ['operation', '/垂钓 操作 fo_test', home], ['catalog', '/垂钓 鱼谱', inventory]
  ]) {
    const result = delivered(await app.runHandler(handler, app.events.privateMessage({ text: command, platform: 'qq-bot' })), `子页返回·${view}`);

    assert.match(result.text, /‹返回›/);
    assert.equal(result.commands.filter(link => link === target).length, 1);
    if (view === 'catalog') { assert.ok(!result.commands.includes('/垂钓 渔获 1')); }
  }

  let selected = base({ view: 'gear', title: '原竿详情', footer: [{ label: '返回钓具', command: '/垂钓 钓具 2' }] });
  const exact = await gameFixture(t, request => businessEnvelope(request.bid, selected));
  const show = async (text: string) => delivered(await exact.app.runHandler(handler, exact.app.events.privateMessage({ text, platform: 'qq-bot' })), text);

  assert.deepEqual((await show('/垂钓 钓竿 fr_test')).commands.slice(-6), ['/垂钓 钓具 2', ...defaultBarCommands]);
  selected = base({ view: 'sale-receipt', title: '渔获出售完成', footer: [
    { label: '返回垂钓', command: home }, { label: '渔获', command: inventory }, { label: '渔市', command: '/垂钓 渔市' }
  ] });
  const sale = await show('/垂钓 操作 fo_original 2');

  assert.deepEqual(sale.commands.slice(-8), [home, inventory, '/垂钓 渔市', ...defaultBarCommands]);
  assert.doesNotMatch(sale.text, /‹返回›/);
});

test('放生原预览显示筑基三十尾总重及前十二尾编号，其余十八尾仍由原引用确认',async t=>{
  const selected=Array.from({length:30},(_,index)=>({id:`ff_${(index+512).toString(16).padStart(32,'0')}`,weightG:450+100*index}));
  const totalWeightG=selected.reduce((total,fish)=>total+fish.weightG,0);
  assert.equal(totalWeightG,57000);
  const lines=['铁鳞鲫：⭐⭐ → ⭐⭐⭐','闭关修为 +2% → 3%','本次选择30条鱼，重量：57.000千克','默认优先选择最轻的鱼，同重按编号排序；下列原编号和重量已固定。',...selected.slice(0,12).map(fish=>`${fish.id} · 铁鳞鲫 · 重量：${(fish.weightG/1000).toFixed(3)}千克`),'其余18条也已按原编号选定。'];
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,r.path.endsWith('fishing.confirm')?base({view:'receipt',title:'放生升星完成',operationId:'release-original'}):base({view:'confirmation',title:'放生预览',sections:[{title:'本次放生',id:'',suffix:'',lines,actions:[]}],confirmationRef:ref,operationId:'release-original',expiresAt:'2026-11-04T23:00:00+08:00',footer:[{label:'确认放生',command:`/垂钓 确认 ${ref}`},{label:'取消',command:'/垂钓 赐福'}]})));
  const preview=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓 赐福预览 fishing_r2_a',platform:'qq-bot'})),'放生原预览');
  assert.deepEqual(requests[0].body.arguments,{kind:'blessing-unlock',speciesId:'fishing_r2_a'});
  assert.match(preview.text,/本次选择30条鱼，重量：57\.000千克/);
  assert.match(preview.text,/闭关修为 \+2% → 3%/);
  for(const fish of selected.slice(0,12)){assert.ok(preview.text.includes(fish.id));assert.ok(preview.text.includes(`${(fish.weightG/1000).toFixed(3)}千克`));}
  for(const fish of selected.slice(12))assert.ok(!preview.text.includes(fish.id));
  assert.match(preview.text,/其余18条也已按原编号选定。/);
  const command=preview.commands.find(command=>command.startsWith('/垂钓 确认 '))!;
  for(let i=0;i<2;i++)delivered(await app.runHandler(handler,app.events.privateMessage({text:command,platform:'qq-bot'})),'放生原确认');
  assert.deepEqual(requests.slice(1).map(request=>request.body.arguments),[{ref},{ref}]);
  assert.equal(requests.length,3);
  assert.ok(requests.slice(1).every(request=>request.path.endsWith('/fishing.confirm')));
});

test('首次壁后幽潭四段剧情使用通用气泡，只接原建塘预览且不自动发物',async t=>{
  const story=['洞府深处，一缕幽光从石壁裂隙中透出。你将灵力探入，轻轻一震，积尘簌簌落下，石壁竟缓缓裂开。','','壁后别有天地。寒雾缭绕，一口幽潭静卧其中，水色如墨，深不见底。潭心偶尔掠过一道银鳞，转瞬便沉入幽暗。','','潭边，一具枯骨倚石而坐，身旁斜放着一根蒙尘竹竿，膝前压着一张泛黄舆图。你拂去浮尘，图上“渔市”二字依然清晰。','','潭畔阵纹残缺，淤塞的灵脉仍有微弱灵气流转。若将此处整修，便可辟作洞府中的垂钓水域。'];
  const intro=base({view:'intro',title:'洞府奇遇 · 壁后幽潭',sections:[{title:'',id:'',suffix:'',lines:story,actions:[]},{title:'整修所需',id:'',suffix:'',lines:['需达到炼气九层及以上','灵石：10,000','整修后开放炼气水域，获得青竹灵竿×1。'],actions:[]}],footer:[{label:'整修幽潭',command:'/垂钓 建塘'},{label:'暂且离开',command:'/洞府'}]});
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,r.path.endsWith('fishing.preview')?base({view:'confirmation',title:'开辟预览',sections:[{title:'费用',id:'',suffix:'',lines:['灵石：10,000','建塘成功后赠青竹灵竿1根'],actions:[]}],confirmationRef:ref,operationId:'intro-build-original',expiresAt:'2026-11-04T23:00:00+08:00'}):intro));
  const page=delivered(await app.runHandler(handler,app.events.privateMessage({text:'/垂钓',platform:'qq-bot'})),'首次洞府剧情');
  assert.match(page.text,/洞府奇遇 · 壁后幽潭/);
  for(const paragraph of story.filter(Boolean))assert.ok(page.text.includes(paragraph));
  assert.deepEqual(page.commands,['/垂钓 建塘','/洞府',...defaultBarCommands]);
  assert.deepEqual(requests[0].body.arguments,{view:'overview'});
  assert.equal(requests.length,1);
  assert.ok(app.run(()=>matchesGameCommand({name:'private.message.create',MessageText:'/洞府'})));
  const preview=delivered(await app.runHandler(handler,app.events.privateMessage({text:page.commands[0],platform:'qq-bot'})),'原建塘预览');
  assert.deepEqual(requests[1].body.arguments,{kind:'build'});
  assert.ok(preview.commands.includes(`/垂钓 确认 ${ref}`));
  assert.ok(requests.every(request=>!request.path.endsWith('fishing.confirm')));
});


