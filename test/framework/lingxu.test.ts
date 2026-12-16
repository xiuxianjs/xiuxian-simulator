import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import handler from '../../src/response/lingxu/res';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => {
  mock.timers.reset();
  await shutdownLogger();
});

test('灵墟洞天：裸指令、返回、说明与确认按钮', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
    title: '灵墟洞天',
    lines: ['说明：走到目标旁再采集。'],
    buttons: [{ label: '进入洞天', command: '进入' }, { label: '玩法说明', command: '说明' }]
  }));

  for (const text of ['灵墟洞天', '/灵墟洞天', '/灵墟洞天 进入']) {
    const result = await app.runHandler(handler, app.events.groupMessage({ text, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(message.nodes);
    assert.ok(view.commands.includes('/灵墟洞天 进入'), JSON.stringify(view));
    assert.ok(view.commands.includes('/灵墟洞天 说明'));
    assert.doesNotMatch(JSON.stringify(message.nodes), /"autoEnter":true|qqbot-cmd-enter[^"]*show/);
    assert.ok(requests.at(-1)?.path.endsWith('/lingxu.command'));
    assert.ok(requests.at(-1)?.idempotencyKey);
  }
  for (const text of ['灵墟其他插件', '/灵墟 进入', '灵墟', '灵墟洞天外', '移动 上']) {
    const ignored = await app.runHandler(handler, app.events.groupMessage({ text, platform: 'qq-bot' }));
    assert.equal(ignored.messages.length, 0);
    assert.equal(ignored.nextCalls.length, 1);
  }
});

test('游戏路由只接收完整洞天入口', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
    title: '灵墟洞天', lines: ['说明：点进入洞天开始。'], buttons: [{ label: '进入洞天', command: '进入' }]
  }));
  const { router } = app.run(createGameRouter);
  await app.mount({ responseRouter: router });
  const result = await app.dispatch(app.events.groupMessage({ text: '灵墟洞天', platform: 'qq-bot' }));
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].body.arguments, { command: '' });
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  assert.ok(inspectMessage(result.messages[0].nodes).commands.includes('/灵墟洞天 进入'));
  for (const command of ['移动 上', '移动 右 5', '移动 下3', '移动 左']) {
    await app.dispatch(app.events.groupMessage({ text: '灵墟洞天 ' + command, platform: 'qq-bot' }));
    assert.deepEqual(requests.at(-1)?.body.arguments, { command });
  }
});

test('当前地图：坐标、玩家和怪物的同行前往按钮不直发', async t => {
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, {
    title: '当前地图 · 霜息岭',
    lines: ['位置：(268,448) · 化神 · 感知 32 格'],
    targets: [
      { number: 1, kind: '玩家', name: '青禾', direction: '西南', distance: 14, x: 259, y: 459, label: '前往', command: '寻人 1216 411982 2 1' },
      { number: 2, kind: '怪物', name: '入墟魔修', direction: '东北', distance: 16, x: 282, y: 441, label: '前往', command: '追踪 1216 395859 105062400000' }
    ],
    buttons: [{ label: '刷新附近', command: '附近' }]
  }));
  const result = await app.runHandler(handler, app.events.groupMessage({ text: '/灵墟洞天 当前地图', platform: 'qq-bot' }));
  const message = result.messages[0];
  const view = inspectMessage(message.nodes);
  assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  assert.match(view.text, /【玩家】青禾.*259,459/);
  assert.match(view.text, /【怪物】入墟魔修.*282,441/);
  for (const direction of ['上', '下', '左', '右']) {
    assert.ok(view.commands.includes('/灵墟洞天 移动 ' + direction));
  }
  assert.ok(view.commands.every(command => /^\/灵墟洞天(?: |$)/u.test(command)));
  assert.ok(view.commands.includes('/灵墟洞天 休息'));
  assert.ok(view.commands.includes('/灵墟洞天 寻人 1216 411982 2 1'));
  assert.ok(view.commands.includes('/灵墟洞天 追踪 1216 395859 105062400000'));
  assert.doesNotMatch(JSON.stringify(message.nodes), /"autoEnter":true|qqbot-cmd-enter[^"]*show/);
});

test('洞天请求失败只提示核对，不回显原文', async t => {
  const { app } = await gameFixture(t, () => ({ code: 'UNKNOWN', message: '回显占位词' }), 400);
  const result = await app.runHandler(handler, app.events.groupMessage({ text: '/灵墟洞天 回显占位词', platform: 'qq-bot' }));
  const message = result.messages[0];
  assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(message.nodes);
  assert.ok(view.commands.includes('/灵墟洞天 行记'));
  assert.doesNotMatch(JSON.stringify(message.nodes), /回显占位词/);
});
