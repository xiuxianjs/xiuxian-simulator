import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { Router, shutdownLogger, ResultCode, createResult } from 'alemonjs';
import { createMarkdownText } from '../../node_modules/@alemonjs/qq-bot/lib/format.js';
import celestial from '../../src/response/signIn/celestial/res';
import signIn from '../../src/response/signIn/newcomer/res';
import hub from '../../src/response/signIn/hub/res';
import newcomer from '../../src/response/activity/newcomerLoginClaim/res';
import { businessEnvelope, gameFixture } from './fixture';

// The project analytics batcher owns native timers, outside app.clock. Keep them
// paused for this serial suite; reset discards pending analytics flushes at exit.
before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => {
  mock.timers.reset();
  await shutdownLogger();
});
const partial = {
  results: [
    { name: '日常签到', status: 'done', message: '签到成功（累计3天）\n获得：签到币 ×25' },
    { name: '新人签到', status: 'error', message: '加载失败' },
    { name: '宗门签到', status: 'skip', message: '不可用' }
  ]
};

for (const privateChat of [false, true]) {
  test(`真实统一签到处理器保留部分失败及重试按钮（${privateChat ? '私聊' : '群聊'}）`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid,
      request.path.endsWith('/online-encounter.check')
        ? { triggered: false, pending: null, nextCheckAt: '2099-01-01T00:00:00Z', nextGameDayAt: '2099-01-01T16:00:00Z', quotaExhausted: false }
        : partial
    ));
    const event = privateChat
      ? app.events.privateMessage({ text: '/签到', platform: 'qq-bot' })
      : app.events.groupMessage({ text: '/签到', platform: 'qq-bot' });
    const result = await app.runHandler(hub, event);
    assert.equal(requests.filter(request => request.path.endsWith('/checkin.hub')).length, 1, '一次指令只提交一次签到');
    assert.deepEqual(requests[1]?.body.arguments, { panel: 'checkin' });
    assert.equal(requests[0].path, '/api/v2/robot/business/checkin.hub');
    assert.ok(requests[0].idempotencyKey);
    assert.equal(requests[0].body.messageText, '/签到');
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.ok(message.text.includes('完成 1 项 · 跳过 1 项 · 待处理 1 项'));
    assert.ok(message.text.indexOf('加载失败') < message.text.indexOf('签到成功'));
    for (const text of ['日常签到', '签到成功', '获得：签到币 ×25', '新人签到', '加载失败', '宗门签到', '不可用']) assert.ok(message.text.includes(text), message.text);
  for (const symbol of ['✅', '❌', '·']) assert.ok(message.text.includes(symbol), message.text);
    for (const command of ['/新人签到', '/商店 签到', '/任务面板 待办', '/我']) assert.ok(message.commands.includes(command), command);
    assert.equal(message.commands.includes('/日常签到'), false, '成功项不提供重试');
    assert.equal(message.commands.includes('/宗门签到'), false, '跳过项不提供重试');
    assert.equal(message.target?.targetId, privateChat ? event.UserId : event.ChannelId);
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  });
}

test('后端业务拒绝只展示原气泡一次，不重新提交签到', async t => {
  const reply = { title: '签到', heading: '', text: '今日签到暂不可用', buttons: [], advice: [] };
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, undefined, [reply]));
  const result = await app.runHandler(hub, app.events.privateMessage({ text: '/签到', platform: 'qq-bot' }));
  assert.equal(requests.length, 1);
  assert.equal(result.messages.length, 1);
  assert.ok(result.messages[0].text.includes(reply.text));
  assert.ok(result.messages[0].commands.includes('/任务面板 待办'));
});

test('真实新人签到处理器展示奖励并提供当天历练入口', async t => {
  const data = { code: 'OK', data: { claimDay: 1, spiritCrystal: 8, grantedItems: ['灵草×2'] } };
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
  const result = await app.runHandler(newcomer, app.events.privateMessage({ text: '/初入仙途签到', platform: 'qq-bot' }));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].path, '/api/v2/robot/business/checkin.newcomer-login');
  assert.equal(result.messages.length, 1);
  for (const text of ['第1天修行完成', '灵晶×8', '灵草×2']) assert.ok(result.messages[0].text.includes(text));
  assert.ok(result.messages[0].commands.includes('/初入仙途 1'));
});

for (const [code, expected] of [
  ['ALL_CLAIMED', '全部7天签到'],
  ['NO_CLAIMABLE', '前6天错过不可补领']
]) {
  test(`新人签到 ${code} 不展示虚假奖励`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, { code }));
    const result = await app.runHandler(newcomer, app.events.privateMessage({ text: '/初入仙途签到', platform: 'qq-bot' }));
    assert.equal(requests.length, 1);
    assert.equal(result.messages.length, 1);
    assert.ok(result.messages[0].text.includes(expected));
    assert.equal(result.messages[0].text.includes('获得：'), false);
  });
}

test('模拟平台拒绝发送时，消息记录与发送结果都可检查', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid,
      request.path.endsWith('/online-encounter.check')
        ? { triggered: false, pending: null, nextCheckAt: '2099-01-01T00:00:00Z', nextGameDayAt: '2099-01-01T16:00:00Z', quotaExhausted: false }
        : partial
    ));
  app.actions.on('message.send', () => [createResult(ResultCode.Fail, '平台拒绝发送', null)]);
  const result = await app.runHandler(hub, app.events.privateMessage({ text: '/签到', platform: 'qq-bot' }));
  assert.equal(requests.length, 1);
  assert.equal(result.messages.length, 1, '记录的是发送尝试');
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Fail);
});

test('挂载真实处理器后，路由分发执行签到；同一消息去重且不重复写入', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid,
      request.path.endsWith('/online-encounter.check')
        ? { triggered: false, pending: null, nextCheckAt: '2099-01-01T00:00:00Z', nextGameDayAt: '2099-01-01T16:00:00Z', quotaExhausted: false }
        : partial
    ));
  const router = Router.create({ events: ['message.create'] });
  router.use('签到', async () => ({ default: hub }));
  await app.mount({ responseRouter: router.define });
  const event = app.events.groupMessage({ text: '签到', platform: 'qq-bot' });
  const first = await app.dispatch(event);
  assert.equal(first.messages.length, 1);
  const duplicate = await app.dispatch({ ...event });
  assert.equal(duplicate.messages.length, 0);
  assert.deepEqual(requests.map(request => request.path), ['/api/v2/robot/business/checkin.hub', '/api/v2/robot/business/online-encounter.check']);
  assert.ok(duplicate.reasons.includes('filtered'));
});

test('群聊首次签到与重复签到均忽略服务端随附的灵宠', async t => {
  const pet = { name: '冥羽鸦', species: 'mingyuya', bloodline: 3, realm: '洞虚初期', status: '已设为出战', remainingSeconds: 88 * 86400 };
  let repeated = false;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid,
      request.path.endsWith('/online-encounter.check')
        ? { triggered: false, pending: null, nextCheckAt: '2099-01-01T00:00:00Z', nextGameDayAt: '2099-01-01T16:00:00Z', quotaExhausted: false }
        : { results: [repeated ? { name: '日常签到', status: 'skip', message: '今日已签到' } : partial.results[0]], pet }
    ));
  const run = async () => {
    const result = await app.runHandler(hub, app.events.groupMessage({ text: '/签到', platform: 'qq-bot', botId: '100017' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    return result.messages[0];
  };
  const signed = await run();
  assert.match(signed.text, /签到成功/);
  repeated = true;
  const already = await run();
  assert.match(already.text, /今日已签到/);
  for (const message of [signed, already]) {
    const markup = message.nodes.flatMap(node => node.type === 'Markdown' ? [createMarkdownText(node.value, 'group')] : []).join('\n');
    assert.doesNotMatch(markup, /冥羽鸦|已设为出战|余寿|#192px/);
    assert.ok(!message.commands.includes('/灵宠面板'));
  }
  assert.ok(!requests.some(request => request.path.endsWith('/spirit-pet-portraits')));
  assert.equal(requests.filter(request => request.path.endsWith('/checkin.hub')).length, 2);
});

for (const privateChat of [false, true]) {
  test(`签到一次展示本人活动和月卡回执，回归异常可单独重试（${privateChat ? '私聊' : '群聊'}）`, async t => {
    const results = [
      { name: '半月活动签到', status: 'done', message: '第7天 · 仙玉 ×10、灵晶 ×3000（含全勤 1500）' },
      { name: '时空活动签到', status: 'skip', message: '今日已签到' },
      { name: '月卡签到', status: 'done', message: '领取1天 · 灵晶 ×600、精力丹 ×5、元力丹 ×5' },
      { name: '回归签到', status: 'error', message: '无法取得回归签到锁' }
    ];
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid,
      request.path.endsWith('/online-encounter.check')
        ? { triggered: false, pending: null, nextCheckAt: '2099-01-01T00:00:00Z', nextGameDayAt: '2099-01-01T16:00:00Z', quotaExhausted: false }
        : { results: [...partial.results, ...results] }
    ));
    const event = privateChat
      ? app.events.privateMessage({ text: '/一键签到', platform: 'qq-bot' })
      : app.events.groupMessage({ text: '/签到', platform: 'qq-bot' });
    const result = await app.runHandler(hub, event);
    assert.equal(requests.filter(r => r.path.endsWith('/checkin.hub')).length, 1);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    for (const row of results) assert.ok(message.text.includes(row.message), message.text);
    for (const cmd of ['/半月活动', '/时空活动', '/领取回归奖励', '/我']) assert.ok(message.commands.includes(cmd), cmd);
    assert.ok(message.commands.every(cmd => Array.from(cmd).length <= 80 && !/补签|道侣|月卡签到/.test(cmd)));
  });
}

test('新人签到与狂欢回执区分领取、过期和待核对，保留日历、返回及常驻底栏', async t => {
  let data: unknown;
  let reason = '';
  const { app, requests } = await gameFixture(t, r => reason
    ? businessEnvelope(r.bid, undefined, [{ title: '', heading: '', text: reason, buttons: [], advice: [] }])
    : businessEnvelope(r.bid, data));
  const progress = { activityDay: 10, claimedDays: 4, deadline: '2026-12-14' };
  const cases = [
    ['新人签到', {}, '今日已签到 · 累计3天\n截止2026-12-30', '今日已签到'],
    ['新人签到', {}, '新人签到活动已于 2026-12-30 结束', '活动已结束'],
    ['新人签到', {}, '', '结果待核对'],
    ['新人狂欢签到', { code: 'NO_CLAIMABLE', ...progress }, '', '第7天奖励已领取'],
    ['初入仙途签到', { code: 'OK', ...progress, data: { claimDay: 7, spiritCrystal: 8, grantedItems: [] } }, '', '累计已领4/7档'],
    ['新人狂欢签到', {}, '当前签到内容已过期，无法补签', '奖励已过期'],
    ['新人狂欢签到', {}, '初入仙途的试炼期已过。\n活动截止：2026-12-14', '活动已结束'],
    ['新人狂欢签到', {}, '', '结果待核对']
  ] as const;
  for (const [command, response, feedback, expected] of cases) {
    data = response;
    reason = feedback;
    const normal = command === '新人签到';
    const event = app.events.groupMessage({ text: '/' + command, platform: 'qq-bot' });
    const sent = (await app.runHandler(normal ? signIn : newcomer, event)).messages[0];
    assert.ok(sent.text.includes(expected), sent.text);
    assert.ok(sent.commands.includes(normal ? '/签到日历 新人' : '/签到日历 狂欢'));
    assert.ok(sent.commands.includes('/签到概览'));
    assert.ok(!sent.commands.includes('/' + command));
    if (!('code' in response) || response.code !== 'OK') assert.doesNotMatch(sent.text, /获得：|领取成功/);
    const bar = sent.nodes.find(node => node.type === 'BT.group');
    assert.ok(bar?.type === 'BT.group');
    assert.deepEqual(bar.value[0].value.map(button => button.value), ['我', '战', '本', '动', '店']);
  }
  assert.equal(requests.length, cases.length);
});

test('登仙台按时段展示实际奖励和上限，重复、未开放及待核对保留查询入口', async t => {
  let reason = '';
  let data: unknown = {
    signedSlots: ['午时', '夜间'],
    issued: [{ type: 'mental', name: '精力', amount: 5 }, { type: 'qi', name: '元力', amount: 0 }],
    slotDetails: [{ window: '12:00—13:00', cap: 100 }, { window: '23:00—次日01:00', cap: 600 }],
    repeatSuffix: ''
  };
  const { app, requests } = await gameFixture(t, r => reason
    ? businessEnvelope(r.bid, undefined, [{ title: '', heading: '', text: reason, buttons: [], advice: [] }])
    : businessEnvelope(r.bid, data));
  const run = async () => {
    const sent = (await app.runHandler(celestial, app.events.groupMessage({ text: '/登仙台签到', platform: 'qq-bot' }))).messages[0];
    assert.ok(sent.commands.includes('/签到日历 时段') && sent.commands.includes('/签到概览'));
    assert.ok(!sent.commands.includes('/登仙台签到'));
    const bar = sent.nodes.find(node => node.type === 'BT.group');
    assert.ok(bar?.type === 'BT.group');
    assert.deepEqual(bar.value[0].value.map(button => button.value), ['我', '战', '本', '动', '店']);
    return sent.text;
  };
  const success = await run();
  assert.match(success, /精力 ×5 · 上限100/);
  assert.match(success, /元力已达上限，本次增加0 · 上限600/);
  for (reason of ['当前时段已签到：午时', '当前不在签到时段']) {
    const text = await run();
    assert.ok(text.includes(reason));
    assert.doesNotMatch(text, /签到成功|实际获得/);
  }
  reason = '';
  data = {};
  assert.match(await run(), /结果待核对/);
  assert.equal(requests.length, 4);
});

test('一键签到按明细区分全部成功、部分成功、已签到和结果待核对', async t => {
  const done = { name: '日常签到', status: 'done', message: '签到成功\n获得：灵石 ×3' };
  const repeat = { name: '登仙台签到', status: 'skip', message: '当前时段已签到：午时' };
  const unknown = { name: '新人签到', status: 'error', message: '内部错误' };
  let results: unknown[] = [];
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, r.path.endsWith('/checkin.hub') ? { results } : { triggered: false, pending: null }));
  for (const [rows, status] of [
    [[done], '全部成功'],
    [[done, repeat, unknown], '部分成功'],
    [[repeat, { name: '宗门签到', status: 'skip', message: '未加入宗门' }], '已签到'],
    [[unknown], '结果待核对'],
    [[], '结果待核对']
  ] as const) {
    results = [...rows];
    const sent = (await app.runHandler(hub, app.events.privateMessage({ text: '/一键签到', platform: 'qq-bot' }))).messages[0];
    assert.ok(sent.text.includes('状态：' + status), sent.text);
    assert.ok(sent.commands.includes('/签到概览'));
    assert.ok(!sent.commands.includes('/新人签到'));
    if (results.includes(repeat)) assert.ok(sent.commands.includes('/签到日历 时段'));
    const bar = sent.nodes.find(node => node.type === 'BT.group');
    assert.ok(bar?.type === 'BT.group');
    assert.deepEqual(bar.value[0].value.map(button => button.value), ['我', '战', '本', '动', '店']);
  }
  assert.equal(requests.filter(r => r.path.endsWith('/checkin.hub')).length, 5);
});
