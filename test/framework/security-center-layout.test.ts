import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';
import { createGameRouter } from '../../src/router';

after(() => shutdownLogger());

test('安全中心真实路由展示本人状态及操作，拒绝群聊异常成功回执', async t => {
  let hasPassword = false;
  let unavailable = false;
  const { app, requests } = await gameFixture(t, request => {
    assert.ok(request.path.endsWith('/account.security-center'));
    if (unavailable) return businessEnvelope(request.bid, undefined, [{
      title: '占位标题', heading: '', text: '用户信息未找到，请先注册账号', advice: [], buttons: []
    }]);
    return businessEnvelope(request.bid, { playerId: 1, name: '测试角色', hasPassword });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const open = async (text: string, privateChat: boolean) => {
    const params = { text, platform: 'qq-bot' };
    const result = await app.dispatch(privateChat ? app.events.privateMessage(params) : app.events.groupMessage(params));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    return inspectMessage(result.messages[0].nodes);
  };
  for (const text of ['/安全中心', '/我的账号', '/我的安全中心']) {
    const view = await open(text, true);
    assert.match(view.text, /测试角色 #1[\s\S]*账号已识别[\s\S]*钥匙泡密码/);
    assert.match(view.text, /临时登录[\s\S]*管理密码/);
    assert.deepEqual(view.commands, ['/登录', '/绑定手机 ', '/设置密码', '/更多', ...globalNavigationCommands]);
    assert.deepEqual(requests.at(-1)?.body.arguments, { private: true, profileVersion: 2 });
  }
  hasPassword = true;
  const configured = await open('/安全中心', true);
  assert.match(configured.text, /钥匙泡密码/);
  assert.match(configured.text, /管理密码/);
  const group = await open('/安全中心', false);
  assert.match(group.text, /仅限私聊/);
  assert.doesNotMatch(group.text, /测试角色|#1|固定密码/);
  assert.deepEqual(group.commands, []);
  assert.deepEqual(requests.at(-1)?.body.arguments, { private: false, profileVersion: 2 });
  unavailable = true;
  const failed = await open('/安全中心', true);
  assert.match(failed.text, /账号资料暂时无法读取/);
  assert.deepEqual(failed.commands, ['/安全中心', '/更多', ...globalNavigationCommands]);
  assert.doesNotMatch(failed.text, /请先注册|占位标题/);
  assert.equal(requests.length, 6);
});
