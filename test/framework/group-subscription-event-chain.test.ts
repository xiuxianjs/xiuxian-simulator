import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { createTestApp, inspectMessage } from 'alemonjs/testing';
import handler from '../../src/response/groupSubscription/res';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());
test('群订阅只处理明确指令，其余消息继续事件链', async t => {
  const app = createTestApp({ config: { 'qq-bot': { app_id: '123' } } });
  t.after(() => app.dispose());
  for (const text of ['/开启群订阅 其他插件', '/关闭群订阅额外内容', '订阅相关讨论']) {
    const result = await app.runHandler(handler, app.events.groupMessage({ platform: 'qq-bot', text }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.nextCalls.length, 1);
    assert.deepEqual(result.messages, []);
  }
});

test('成功回执查询当前订阅，读取失败不重发原操作', async t => {
  let readFails = false;
  const { app, requests } = await gameFixture(t, request => {
    if (request.path.endsWith('/settings.overview')) {
      if (readFails) throw new Error('read error');
      return businessEnvelope(request.bid, { subscription: {
        platform: 'qq-bot', channelId: 'group-elsewhere', botId: null, targetScope: 'group',
        isEnabled: true, failureCount: 2, lastDeliveryAt: null, lastError: '内部诊断占位词',
        channelState: { state: 'blocked' }
      } });
    }
    assert.ok(request.path.endsWith('/notifications.group-enable'));
    return businessEnvelope(request.bid, { switched: true });
  });
  for (const fail of [false, true]) {
    readFails = fail;
    const result = await app.runHandler(handler, app.events.groupMessage({ text: '/开启群订阅', platform: 'qq-bot' }));
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, /已将订阅群切换至本群/);
    assert.match(view.text, fail ? /群订阅暂时无法读取/ : /已订阅其他群[\s\S]*投递：平台主动通知受限/);
    assert.doesNotMatch(view.text, /内部诊断占位词|group-elsewhere|结果待核对/);
    assert.ok(view.commands.includes('/通知设置'));
    assert.ok(view.commands.includes('/我的通知'));
    assert.ok(!view.commands.includes('/开启群订阅'));
    const [write, read] = requests.slice(-2);
    assert.ok(write.path.endsWith('/notifications.group-enable'));
    assert.ok(read.path.endsWith('/settings.overview'));
    assert.deepEqual(read.body.arguments, { includeGroup: true });
    assert.notEqual(read.idempotencyKey, write.idempotencyKey);
  }
  assert.equal(requests.length, 4);
});
