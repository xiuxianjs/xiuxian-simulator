import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());

test('结交及审核回执只按服务端确认状态展示，保持五键及原操作编号', async t => {
  const access = { canUseFifthLayerFeature: true, canUseSpar: true, realmName: '炼气五层' };
  const mutation = { success: true, requestId: 22, targetName: '本人', fromUserName: '青云', message: '已同意好友申请' };
  let data: unknown;
  let reason: string | undefined;
  const { app, requests } = await gameFixture(t, request => reason === undefined
    ? businessEnvelope(request.bid, data)
    : businessEnvelope(request.bid, undefined, [{ title: '', heading: '', text: reason, buttons: [], advice: [] }]));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const sent = { outcome: 'result', realmName: '炼气五层', targetId: '2', target: { id: 2, name: '青云' }, request: { ...mutation, targetName: '青云', message: '好友申请已发送' } };
  const rejected = { outcome: 'rejected', listed: true, fromUserName: '青云', realmName: null };
  for (const [command, value, error, pattern] of [
    ['/结交 2', sent, undefined, /结交申请已发送/],
    ['/同意结交 22', { access, data: mutation }, undefined, /已成为好友/],
    ['/拒绝结交 22', { access, data: rejected }, undefined, /已拒绝申请/],
    ['/同意结交 22', { access, data: { ...mutation, requestId: 23 } }, undefined, /结果待核对/],
    ['/拒绝结交 22', { access, data: { ...rejected, outcome: 'failed', listed: false, fromUserName: null } }, undefined, /结果待核对/],
    ['/结交 2', { ...sent, request: { ...sent.request, success: false } }, undefined, /结果待核对/],
    ['/同意结交 22', undefined, '好友申请已过期', /申请已过期/],
    ['/结交 2', undefined, '已发送过结交申请，请等待对方处理', /等待对方处理/],
    ['/拒绝结交 22', undefined, '内部异常占位词', /结果待核对/]
  ] as const) {
    data = value;
    reason = error;
    const result = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, pattern);
    assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
    assert.ok(view.commands.includes('/我的好友'));
    if (!command.startsWith('/结交 ')) assert.ok(view.commands.includes('/好友申请'));
    assert.doesNotMatch(view.text, /内部异常占位词/);
    assert.ok(!view.commands.some(cmd => /^\/(结交|同意结交|拒绝结交)\s+\d/.test(cmd)));
  }
  assert.equal(requests.length, 9);
});
