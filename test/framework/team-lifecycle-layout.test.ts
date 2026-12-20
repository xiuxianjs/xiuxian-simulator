import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());

test('创建、离开和解散回执根据服务端成功标记展示，失败与未知结果提供查询入口', async t => {
  let data: unknown;
  let refusal: string | undefined;
  const { app, requests } = await gameFixture(t, request => refusal === undefined ? businessEnvelope(request.bid, data) : businessEnvelope(request.bid, undefined, [{ title: '', heading: '', text: refusal, advice: [], buttons: [] }]));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    { command: '/创建队伍', data: { id: 23 }, text: ['新队伍 #23', '队伍创建成功', '你是队长'], actions: ['/邀请入队 ', '/队伍申请'] },
    { command: '/离开队伍', data: { left: true }, text: ['你已离开队伍', '其余成员仍留在原队伍', '按出战位置顺序继任'], actions: ['/队伍列表'] },
    { command: '/解散队伍', data: { disbanded: true }, text: ['队伍已解散', '所有原队员及队长已退出', '申请记录已移除', '待处理邀请失效'], actions: ['/队伍列表'] }
  ];
  for (const entry of cases) {
    for (const isPrivate of [true, false]) {
      for (const raw of [entry.data, {}]) {
        data = raw;
        const event = isPrivate ? app.events.privateMessage({ text: entry.command, platform: 'qq-bot' }) : app.events.groupMessage({ text: entry.command, platform: 'qq-bot' });
        const result = await app.dispatch(event);
        assert.deepEqual(result.errors, []);
        assert.equal(result.messages.length, 1);
        const view = inspectMessage(result.messages[0].nodes);
        assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
        assert.ok(view.commands.includes('/我的队伍'));
        if (raw === entry.data) {
          for (const text of entry.text) assert.ok(view.text.includes(text), view.text);
          for (const action of entry.actions) assert.ok(view.commands.includes(action), action);
        } else {
          assert.match(view.text, /结果待核对/);
          assert.doesNotMatch(view.text, /队伍创建成功|你已离开队伍|队伍已解散/);
          assert.ok(!view.commands.some(cmd => /^\/(创建队伍|离开队伍|解散队伍|邀请入队)/.test(cmd)));
        }
      }
    }
  }
  for (const [command, reason, status] of [
    ['/创建队伍', '玩家已经在队伍中', '操作未完成'],
    ['/离开队伍', 'record not found', '离开未完成'],
    ['/解散队伍', '只有队长可以解散队伍', '操作未完成'],
    ['/解散队伍', '当前队长身份已失效，请刷新队伍信息', '操作未完成'],
    ['/解散队伍', '队伍已失效，请刷新队伍列表', '操作未完成'],
    ['/创建队伍', '队伍服务未启用', '服务暂不可用'],
    ['/解散队伍', '内部诊断占位词', '结果待核对']
  ]) {
    refusal = reason;
    const result = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(view.text.includes(status), view.text);
    assert.doesNotMatch(view.text, /内部诊断占位词|record not found/);
    assert.ok(view.commands.includes('/我的队伍'));
    assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
    assert.ok(!view.commands.includes(command));
  }
  assert.equal(requests.length, 19);
  for (const req of requests) {
    assert.deepEqual(req.body.arguments, {});
    assert.ok(req.idempotencyKey);
  }
});
