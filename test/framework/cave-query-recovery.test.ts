import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import own from '../../src/response/cavePlot/info/res';
import logs from '../../src/response/cavePlot/logs/res';
import nearby from '../../src/response/cavePlot/nearby/res';
import visit from '../../src/response/cavePlot/visit/res';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';
before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });
const entries = [
 { handler: own, op: 'cave.view', text: '/灵田', args: {} },
 { handler: logs, op: 'cave.logs', text: '/灵田记录', args: { page: '1' } },
 { handler: nearby, op: 'cave.nearby', text: '/附近灵田', args: {} },
 { handler: visit, op: 'cave.visit', text: '/查看灵田 2', args: { target: { uid: 2 }, suggestTargets: true } }
];
for (const entry of entries) for (const isPrivate of [false, true]) for (const wire of ['http', 'feedback', 'structured', 'malformed', 'internal']) test(`cave query ${entry.op} ${wire} private=${isPrivate}`, async t => {
 const { app, requests } = await gameFixture(t, request => wire === 'http' ? { code: 'CONFLICT', message: '原查询拒绝' } : wire === 'internal' ? { code: 'INTERNAL', message: 'private query SQL' } : businessEnvelope(request.bid, wire === 'malformed' ? {} : undefined, wire === 'malformed' ? [] : [{ title: '原标题', heading: '原抬头', text: '原查询拒绝', quote: '原引用', blocks: [{ text: '原说明', quoted: true, inlineButtons: [{ label: '原内联', command: '/丹方' }] }], buttons: [{ label: '原返回', command: '/我的境界' }], advice: wire === 'structured' ? [{ command: '/我的信息', description: '原服务建议' }] : [] }]), wire === 'http' ? 409 : wire === 'internal' ? 500 : 200);
 const event = isPrivate ? app.events.privateMessage({ text: entry.text, platform: 'qq-bot' }) : app.events.groupMessage({ text: entry.text, platform: 'qq-bot' }); const result = await app.runHandler(entry.handler, event); const view = inspectMessage(result.messages[0].nodes); assert.equal(requests.length, 1); assert.ok(requests[0].path.endsWith('/' + entry.op)); assert.deepEqual(requests[0].body.arguments, entry.args); assert.ok(requests[0].idempotencyKey); assert.equal(result.messages.length, 1); assert.ok(view.text.includes(wire === 'malformed' || wire === 'internal' ? '失败' : '原查询拒绝')); assert.ok(!view.text.includes('private query')); assert.ok(!view.text.includes('暂无灵田记录'));
 if (wire === 'feedback' || wire === 'structured') { for (const text of ['原标题', '原抬头', '原引用', '原说明']) assert.ok(view.text.includes(text)); for (const command of ['/丹方', '/我的境界']) assert.ok(view.commands.includes(command)); }
 if (wire === 'structured') assert.ok(view.text.includes('原服务建议')); else assert.ok(view.commands.includes('/灵药师')); assert.ok(!view.commands.some(command => /^\/(播种|开垦|偷药|协作灵田)\s/.test(command))); assert.equal(result.messages[0].target?.targetId, isPrivate ? event.UserId : event.ChannelId); assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
});
for (const entry of entries.slice(0, 2)) for (const isPrivate of [false, true]) for (const guide of [false, true]) test(`cave query retains real realm or profession refusal ${entry.op} guide=${guide} private=${isPrivate}`, async t => {
 const reason = guide ? '你尚未开始灵药师指引。\n\n请先发送 /加入灵药师，开启洞府灵田与灵药师成长。' : '炼气九层及以上方可使用洞府系统，当前境界：炼气八层'; const command = guide ? '/加入灵药师' : '/我的境界'; const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, undefined, [{ title: '', heading: '', text: reason, buttons: [{ label: '原指引入口', command }], advice: [] }])); const result = await app.runHandler(entry.handler, isPrivate ? app.events.privateMessage({ text: entry.text, platform: 'qq-bot' }) : app.events.groupMessage({ text: entry.text, platform: 'qq-bot' })); const view = inspectMessage(result.messages[0].nodes); assert.equal(requests.length, 1); assert.ok(view.text.includes(reason)); assert.ok(view.commands.includes(command)); assert.ok(view.commands.includes(guide ? '/灵药师' : '/查看主线')); assert.ok(view.text.includes(guide ? '职业进度与人物境界分别核对' : '挑战主线获取修为')); if (guide) assert.ok(view.text.includes('查看服务器当前步骤')); assert.ok(!view.commands.includes('/商店 万宝楼')); assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
});
const plot = { plotIndex: 2, plotState: 'cultivated', fieldGrade: 1, seedName: '原灵种', seedMatureHours: 12, seedStageSplit: null, cropName: '原灵植', baseYield: 3, expReward: 4, abnormalFlags: 1, abnormalStateCount: 1, isMature: false, plantedAt: null, matureAt: '2026-12-01T12:00:00Z', remainingSeconds: 7200, title: '原地块', detail: '原地块详情', capabilities: [{ kind: 'care', careAction: 'water' }] };
const overview = { plots: [plot], maxPlots: 2, cultivatedCount: 1, plantedCount: 1, matureCount: 0, abnormalCount: 1, auraScore: 10, auraLevel: '原等级', auraLabel: '原灵气', activeFormations: [] };
const logData = { realmName: '元婴', canUseCave: true, lockedMessage: '', hasCavePlot: true, logs: [], page: 1, total: 0, totalPages: 1 };
const friend = { ownerId: 2, ownerName: '原田主', relation: 'friend', relationLabel: '好友', canViewPlots: true, canCollaborate: true, canSteal: true, auraText: '10分', summaryText: '', stolenStatusText: '原被访状态', recentLogs: [], capabilities: [{ kind: 'collaborate', careAction: 'water' }, { kind: 'steal' }], summary: overview };
for (const isPrivate of [false, true]) for (const entry of entries) test(`normal cave query facts ${entry.op} private=${isPrivate}`, async t => {
 const data = entry.handler === own ? { access: { canUseCave: true, hasCavePlot: true, lockedMessage: '', realmName: '元婴' }, overview } : entry.handler === logs ? { ...logData, logs: ['原记录，实际收获2份'], total: 1 } : entry.handler === nearby ? { players: [{ ownerId: 2, ownerName: '原田主', relation: 'friend', relationLabel: '好友', auraText: '10分', stolenStatusText: '原被访状态', canSteal: true }] } : friend;
 const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data)); const event = isPrivate ? app.events.privateMessage({ text: entry.text, platform: 'qq-bot' }) : app.events.groupMessage({ text: entry.text, platform: 'qq-bot' }); const result = await app.runHandler(entry.handler, event); const view = inspectMessage(result.messages[0].nodes); assert.equal(requests.length, 1); assert.ok(view.text.includes(entry.handler === logs ? '原记录，实际收获2份' : entry.handler === nearby ? '原田主' : '原地块详情')); if (entry.handler === visit) assert.ok(view.commands.includes('/协作灵田 2 浇灌 2')); assert.equal(result.messages[0].target?.targetId, isPrivate ? event.UserId : event.ChannelId); assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
});
for (const isPrivate of [false, true]) for (const kind of ['logs', 'nearby', 'restricted', 'visible-empty', 'missing-plot']) test(`cave query empty or limited ${kind} private=${isPrivate}`, async t => {
 const handler = kind === 'logs' ? logs : kind === 'nearby' ? nearby : kind === 'missing-plot' ? own : visit; const text = kind === 'logs' ? '/灵田记录' : kind === 'nearby' ? '/附近灵田' : kind === 'missing-plot' ? '/灵田 地块 99' : '/查看灵田 2'; const data = kind === 'logs' ? logData : kind === 'nearby' ? { players: [], message: '原列表为空说明' } : kind === 'missing-plot' ? { access: { canUseCave: true, hasCavePlot: true, lockedMessage: '', realmName: '元婴' }, overview } : kind === 'visible-empty' ? { ...friend, summary: { ...overview, plots: [] } } : { ...friend, relation: 'stranger', relationLabel: '陌生人', canViewPlots: false, canCollaborate: false, capabilities: [{ kind: 'steal' }], summary: null, auraText: '不可见', summaryText: '对方洞府气息全无，无从感知。' };
 const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data)); const result = await app.runHandler(handler, isPrivate ? app.events.privateMessage({ text, platform: 'qq-bot' }) : app.events.groupMessage({ text, platform: 'qq-bot' })); const view = inspectMessage(result.messages[0].nodes); assert.equal(requests.length, 1); assert.ok(view.text.includes(kind === 'logs' ? '不证明之前操作未发生' : kind === 'nearby' ? '本次列表未返回目标' : kind === 'missing-plot' ? '旧详情编号不代表地块仍可用' : '不等于零产出'), view.text); assert.ok(view.commands.includes(kind === 'nearby' ? '/我的好友' : '/灵田')); if (kind === 'restricted') { assert.ok(view.text.includes('不可见')); assert.ok(!view.text.includes('原地块详情')); } assert.ok(!view.commands.some(command => /^\/(协作灵田|偷药|播种|开垦)\s/.test(command))); assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
});
for (const isPrivate of [false, true]) for (const kind of ['wrong-owner', 'invalid-owner']) test(`cave query bad target has no interaction buttons ${kind} private=${isPrivate}`, async t => {
 const handler = kind === 'wrong-owner' ? visit : nearby; const data = kind === 'wrong-owner' ? { ...friend, ownerId: 3 } : { players: [{ ownerId: -1, ownerName: '无效田主', relation: 'stranger', relationLabel: '陌生人', auraText: '0', stolenStatusText: '', canSteal: true }] }; const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data)); const text = kind === 'wrong-owner' ? '/查看灵田 2' : '/附近灵田'; const result = await app.runHandler(handler, isPrivate ? app.events.privateMessage({ text, platform: 'qq-bot' }) : app.events.groupMessage({ text, platform: 'qq-bot' })); const view = inspectMessage(result.messages[0].nodes); assert.equal(requests.length, 1); assert.ok(view.text.includes('失败')); assert.ok(view.commands.includes('/我的信息')); assert.ok(!view.commands.some(command => /^\/(查看信息|协作灵田|偷药)\s/.test(command))); assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
});

const growingPlot = { ...plot, plotIndex: 1, abnormalFlags: 0, abnormalStateCount: 0, capabilities: [{ kind: 'accelerate' }] };

test('灵田按材料资格显示开垦和升级，并直接请求一次结算', async t => {
  const commands = ['/一键开垦', '/一键升级'];
  const batchActions = { canAccelerate: false, canRipen: false, canCultivate: false, canUpgrade: false };
  const access = { canUseCave: true, hasCavePlot: true, lockedMessage: '', realmName: '元婴' };
  const { app, requests } = await gameFixture(t, request => {
    const current = { ...overview, batchActions };

    if (request.path.endsWith('/cave.cultivate')) {
      return businessEnvelope(request.bid, { message: '开垦完成，已消耗灵锄和灵土。', overview: current });
    }
    if (request.path.endsWith('/cave.upgrade')) {
      return businessEnvelope(request.bid, { mode: 'command', result: { message: '升级完成，已消耗灵土。', overview: current } });
    }

    return businessEnvelope(request.bid, { access, overview: current });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });

  const send = async (text: string) => {
    const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));

    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    return result.messages[0];
  };
  const unavailable = inspectMessage((await send('/灵田')).nodes);

  assert.ok(commands.every(command => !unavailable.commands.includes(command)));
  batchActions.canCultivate = true;
  const canCultivate = inspectMessage((await send('/灵田')).nodes);

  assert.ok(canCultivate.commands.includes(commands[0]) && !canCultivate.commands.includes(commands[1]));
  batchActions.canUpgrade = true;
  const page = await send('/灵田');
  const view = inspectMessage(page.nodes);

  assert.match(view.text, /当前可开垦.*\n+>\s*‹一键开垦›\s*‹一键升级›/);
  const inline = page.nodes
    .flatMap(node => node.type === 'Markdown' && Array.isArray(node.value) ? node.value : [])
    .flatMap(node => node.type === 'MD.blockquote' && Array.isArray(node.value) ? node.value : [])
    .filter(node => node.type === 'MD.button')
    .filter(node => commands.includes(node.options?.data ?? ''));

  assert.equal(inline.length, 2);
  assert.ok(inline.every(node => node.options?.autoEnter === false && !Object.hasOwn(node.options ?? {}, 'show')));

  assert.match(inspectMessage((await send(commands[0])).nodes).text, /开垦完成/);
  assert.match(inspectMessage((await send(commands[1])).nodes).text, /升级完成/);
  assert.equal(requests.length, 5);
  assert.deepEqual(requests.slice(-2).map(request => [request.path.split('/').at(-1), request.body.arguments]), [
    ['cave.cultivate', { plotIndex: null, all: true, partial: true }],
    ['cave.upgrade', { plotIndex: null, all: true }]
  ]);
});

for (const isPrivate of [false, true]) for (const text of ['/灵田', '/灵田 操作']) {
  test(`灵田一键加速紧接一键打理且没有旧入口 ${text} private=${isPrivate}`, async t => {
    const data = { access: { canUseCave: true, hasCavePlot: true, lockedMessage: '', realmName: '元婴' },
      overview: { ...overview, cultivationCostText: '每块开垦消耗：【灵锄】×1、【灵土】×5', plots: [growingPlot, plot], batchActions: { canAccelerate: true, canRipen: true } } };
    const { app } = await gameFixture(t, request => businessEnvelope(request.bid, data));
    const event = isPrivate ? app.events.privateMessage({ text, platform: 'qq-bot' }) : app.events.groupMessage({ text, platform: 'qq-bot' });
    const result = await app.runHandler(own, event);
    const sent = result.messages[0];
    const markdown = sent.nodes.find(node => node.type === 'Markdown');

    assert.equal(result.actions[sent.actionIndex].results?.[0].code, ResultCode.Ok);
    assert.ok(markdown);
    const suffix = text === '/灵田' ? '' : ' 操作 页 1';
    assert.ok(inspectMessage(sent.nodes).commands.includes('/一键打理灵田' + suffix));
    const tendIndex = markdown.value.findIndex(node => node.type === 'MD.button' && node.options?.data === '/一键日常');

    assert.ok(tendIndex >= 0);
    const accelerateIndex = markdown.value.findIndex(node => node.type === 'MD.button' && node.options?.data === '/一键加速' + suffix);

    assert.equal(accelerateIndex, tendIndex + (text === '/灵田' ? 2 : 1));
    assert.deepEqual(markdown.value[accelerateIndex], { type: 'MD.button', value: '‹一键加速›', options: { data: '/一键加速' + suffix, autoEnter: false } });
    assert.deepEqual(markdown.value[accelerateIndex + 1], { type: 'MD.button', value: '‹一键催熟›', options: { data: '/一键催熟' + suffix, autoEnter: false } });
    const view = inspectMessage(sent.nodes);

    assert.equal(view.commands.filter(command => command === '/一键加速' + suffix).length, 1);
    assert.equal(view.commands.filter(command => command === '/一键催熟' + suffix).length, 1);
    assert.ok(!view.commands.includes('/一键灵田加速'));
    assert.ok(!view.commands.includes('/一键灵田催熟'));
    assert.equal(view.commands.filter(command => command === '/一键日常').length, 1);
    assert.ok(!view.commands.some(command => /^\/(一键)?(浇灌|除虫|除草|收割)/.test(command)));
    if (text === '/灵田') {
      assert.match(view.text, /返回洞府/);
      assert.match(view.text, /‹一键打理›\s*‹一键日常›\s*\n\s*‹一键加速›\s*‹一键催熟›\s*\n\s*‹返回洞府›\s*‹阵法›\s*‹访友›/);
      assert.ok(view.commands.includes('/我的阵法'));
      assert.ok(view.commands.includes('/附近灵田'));
      assert.ok(view.commands.includes('/我的洞府'));
      assert.ok(view.commands.includes('/我的灵田 地块 2'));
      assert.ok(!view.commands.includes('/我的灵田 经营'));
      assert.doesNotMatch(view.text, /每块开垦消耗/);
    } else {
      assert.match(view.text, /每块开垦消耗/);
    }
    for (const command of ['/一键浇灌', '/一键除虫', '/一键除草']) assert.ok(!view.commands.includes(command));
  });
}

const emptyPlot = { ...growingPlot, seedName: '', cropName: '', matureAt: null, remainingSeconds: 0, capabilities: [{ kind: 'plant' }] };
const maturePlot = { ...growingPlot, isMature: true, remainingSeconds: 0, capabilities: [{ kind: 'harvest' }] };
const cropStates = [
  { name: '尚无地块', plots: [], plantedCount: 0, matureCount: 0, canAccelerate: false, canRipen: false },
  { name: '已开垦但未播种', plots: [emptyPlot], plantedCount: 0, matureCount: 0, canAccelerate: false, canRipen: false },
  { name: '仅有锁定地块', plots: [{ ...emptyPlot, plotState: 'locked', capabilities: [] }], plantedCount: 0, matureCount: 0, canAccelerate: false, canRipen: false },
  { name: '作物生长中且两种可用', plots: [growingPlot], plantedCount: 1, matureCount: 0, canAccelerate: true, canRipen: true },
  { name: '仅有成熟作物', plots: [maturePlot], plantedCount: 1, matureCount: 1, canAccelerate: false, canRipen: false },
  { name: '普通加速用尽仍能催熟', plots: [growingPlot], plantedCount: 1, matureCount: 0, canAccelerate: false, canRipen: true },
  { name: '催熟冷却但仍能加速', plots: [growingPlot], plantedCount: 1, matureCount: 0, canAccelerate: true, canRipen: false },
  { name: '种植中但次数库存均不可用', plots: [growingPlot], plantedCount: 1, matureCount: 0, canAccelerate: false, canRipen: false }
];

test('旧服务未提供批量资格时不根据作物名猜测余次', async t => {
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, {
    access: { canUseCave: true, hasCavePlot: true, lockedMessage: '', realmName: '元婴' },
    overview: { ...overview, plots: [growingPlot] }
  }));
  const result = await app.runHandler(own, app.events.privateMessage({ text: '/灵田', platform: 'qq-bot' }));
  const view = inspectMessage(result.messages[0].nodes);
  assert.ok(view.commands.includes('/灵田加速 1'));
  assert.ok(!view.commands.includes('/一键加速'));
  assert.ok(!view.commands.includes('/一键催熟'));
});

for (const text of ['/灵田', '/灵田 操作']) for (const state of cropStates) {
  test(`${text} 按服务端目标次数资格展示一键加速和一键催熟 · ${state.name}`, async t => {
    const data = { access: { canUseCave: true, hasCavePlot: true, lockedMessage: '', realmName: '元婴' },
      overview: { ...overview, plots: state.plots, plantedCount: state.plantedCount, matureCount: state.matureCount,
        batchActions: { canAccelerate: state.canAccelerate, canRipen: state.canRipen } } };
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
    const suffix = text === '/灵田' ? '' : ' 操作 页 1';
    const result = await app.runHandler(own, app.events.privateMessage({ text, platform: 'qq-bot' }));
    const sent = result.messages[0];
    const view = inspectMessage(sent.nodes);

    assert.deepEqual(result.errors, []);
    assert.equal(requests.length, 1);
    assert.ok(requests[0].path.endsWith('/cave.view'));
    assert.equal(result.actions[sent.actionIndex].results?.[0].code, ResultCode.Ok);
    assert.equal(view.commands.includes('/一键加速' + suffix), state.canAccelerate);
    assert.equal(view.commands.includes('/一键催熟' + suffix), state.canRipen);
    assert.ok(!view.commands.includes('/一键灵田催熟'));
    for (const command of ['/一键打理灵田' + suffix, '/一键收割' + suffix, '/一键日常']) assert.equal(view.commands.includes(command), state.matureCount > 0);
  });
}

for (const [command, op, receipt] of [
  ['/一键打理灵田', 'cave.tend-all', '浇灌：6 项'],
  ['/一键收割', 'cave.harvest', '结果：收割 6 块灵田'],
  ['/一键加速 灵肥 2', 'cave.accelerate', '加速完成']
]) test(command + ' 同一气泡刷新第二页，不重放操作', async t => {
  const current = { ...overview, maxPlots: 6, cultivatedCount: 6, batchActions: { canAccelerate: true, canRipen: false },
    plots: Array.from({ length: 6 }, (_, i) => ({ ...growingPlot, title: '新灵植' + (i + 1), plotIndex: i + 1 })) };
  const { app, requests } = await gameFixture(t, request => {
    if (request.path.endsWith('/cave/view')) return { access: { canUseCave: true, hasCavePlot: true, lockedMessage: '', realmName: '元婴' }, overview: current };
    return businessEnvelope(request.bid, op === 'cave.tend-all' ? { message: receipt } : { mode: 'command', result: { message: receipt, overview: current } });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const send = async (text: string) => {
    const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    return inspectMessage(result.messages[0].nodes);
  };
  if (op === 'cave.accelerate') {
    const choices = await send('/一键加速 页 2');
    assert.ok(choices.commands.includes(command + ' 页 2'));
    assert.equal(requests.length, 0);
  }
  const view = await send(command + ' 页 2');
  assert.ok(view.text.includes(receipt), view.text);
  assert.ok(view.text.includes('新灵植6'), view.text);
  assert.ok(view.commands.includes('/一键加速 页 2'));
  assert.ok(!view.commands.includes('/一键收割 页 2'));
  assert.equal(requests.filter(r => r.path.endsWith('/' + op)).length, 1);
  if (op === 'cave.accelerate') assert.deepEqual(requests[0].body.arguments, { mode: 'all', plotIndex: null, accelerator: 'lingfei', count: '2' });
});

for (const [command, title, nextCommand] of [
  ['/灵田加速 1 灵肥 1 地块 1', '第1块灵田', '/一键收割 地块 1'],
  ['/一键加速 灵肥 1 操作 页 2', '灵田操作', '/一键收割 操作 页 1']
]) test(command + ' 刷新原视图，成熟后可直接收割', async t => {
  const current = { ...overview, plots: [maturePlot], matureCount: 1 };
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
    mode: 'command', result: { message: '本轮已成熟', overview: current }
  }));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const result = await app.dispatch(app.events.groupMessage({ text: command, platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(requests.length, 1);
  assert.equal(result.messages.length, 1);
  const view = inspectMessage(result.messages[0].nodes);
  assert.ok(view.text.includes(title), view.text);
  assert.ok(view.text.includes('本轮已成熟'));
  assert.ok(view.commands.includes(nextCommand));
});
