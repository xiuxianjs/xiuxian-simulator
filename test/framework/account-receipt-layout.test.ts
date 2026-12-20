import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import login from '../../src/response/emailSecurity/login';
import { createGameRouter } from '../../src/router';
import { gameFixture } from './fixture';

after(() => shutdownLogger());

test('群聊登录不展示凭据，已移除的设密指令不发起账号请求', async t => {
  const { app, requests } = await gameFixture(t, () => { throw new Error('unexpected request'); });
  const result = await app.runHandler(login, app.events.groupMessage({ text: '/登录', platform: 'qq-bot' }));
  const view = inspectMessage(result.messages[0].nodes);
  assert.match(view.text, /私聊/);
  assert.deepEqual(view.commands, []);
  assert.doesNotMatch(JSON.stringify(result.messages[0].nodes), /temporaryPassword|游戏ID/);
  const before = requests.length;
  await app.mount({responseRouter:app.run(createGameRouter).router});
  const removed = await app.dispatch(app.events.privateMessage({text:'/设置密码 占位密码',platform:'qq-bot'}));
  assert.deepEqual(removed.errors, []);
  assert.doesNotMatch(JSON.stringify(removed.messages),/占位密码|phone-password/);
  assert.equal(requests.length,before);
});
