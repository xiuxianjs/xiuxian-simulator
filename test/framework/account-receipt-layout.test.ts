import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import login from '../../src/response/emailSecurity/login';
import password from '../../src/response/emailSecurity/setPassword';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('密码回执明确成功、失败与待核对，任何群聊成功回执都不展示身份或凭据', async t => {
  let mode = 'success';
  const { app, requests } = await gameFixture(t, request => {
    if (mode === 'failure') return businessEnvelope(request.bid, undefined, [{
      title: '设置密码', heading: '', text: '密码至少6位，请重新输入', buttons: [], advice: []
    }]);
    if (mode === 'pending') throw new Error('私有诊断占位词');
    return businessEnvelope(request.bid, request.path.endsWith('/account.login') ? {
      playerId: 1, temporaryPassword: 'MDEyMzQ1Njc4OWFiY2RlZg', expiresAt: '2027-01-01T00:00:00Z', expiresIn: 1800
    } : { updated: true, playerId: 1, bid: request.bid, minLength: 6 });
  });
  for (const [state, pattern] of [['success', /密码设置成功/], ['failure', /密码设置未完成/], ['pending', /密码设置结果待核对/]] as const) {
    mode = state;
    const result = await app.runHandler(password, app.events.privateMessage({ text: '/设置密码 占位密码', platform: 'qq-bot' }));
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, pattern);
    assert.doesNotMatch(JSON.stringify(result.messages[0].nodes), /占位密码|私有诊断占位词/);
    assert.ok(view.commands.includes('/安全中心'));
    assert.equal(view.commands.includes('/设置密码 '), state === 'failure');
    assert.equal(view.commands.includes('/登录'), state === 'success');
  }
  mode = 'success';
  for (const [handler, text] of [[login, '/登录'], [password, '/设置密码 占位密码']] as const) {
    const result = await app.runHandler(handler, app.events.groupMessage({ text, platform: 'qq-bot' }));
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, /仅限私聊/);
    assert.deepEqual(view.commands, []);
    assert.doesNotMatch(JSON.stringify(result.messages[0].nodes), /temporaryPassword|占位密码|MDEyMzQ1|游戏ID/);
  }
  assert.equal(requests.length, 5);
});
