import assert from 'node:assert/strict';
import { test } from 'node:test';
import axios from 'axios';
import { createResult, ResultCode } from 'alemonjs';
import { createTestApp } from 'alemonjs/testing';
import securityCenter from '../src/response/emailSecurity/securityCenter';
import login from '../src/response/emailSecurity/login';
import password from '../src/response/emailSecurity/setPassword';
import switchUid from '../src/response/emailSecurity/switchUid';

test('group account commands never fall through to separate profile, credential or write routes', async t => {
  const app = createTestApp({
    config: { 'qq-bot': { app_id: '100017' }, 'xiuxian-game': { backend: {
      api_url: 'https://private-account.test', robot_auth_token: 'test-only-token'
    } } }
  });
  t.after(() => app.dispose());
  app.actions.on('message.send', () => [createResult(ResultCode.Ok, '已送达', { id: 'receipt' })]);

  const calls: Array<{ url: string; data: string }> = [];
  t.mock.method(axios, 'create', () => ({
    request: async (options: typeof calls[number]) => {
      calls.push(options);
      return { status: 400, headers: {}, data: JSON.stringify({ error: { code: 'INVALID_ARGUMENT', message: '安全中心及账号安全操作仅限私聊，请私聊机器人发送指令。' } }) };
    }
  }));

  const commands = [
    [securityCenter, '/安全中心', 'account.security-center'],
    [login, '/登录', 'account.login'],
    [password, '/设置密码 example-password', 'account.set-password'],
    [switchUid, '/切换UID 2', null]
  ] as const;
  for (const [handler, text, operation] of commands) {
    calls.length = 0;
    const result = await app.runHandler(handler, app.events.groupMessage({
      text, platform: 'qq-bot', botId: '100017', userId: 'sender'
    }));
    assert.equal(result.messages.length, 1);
    const [message] = result.messages;
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    assert.match(message.text, /仅限私聊/);
    assert.doesNotMatch(message.text, /example-password|temporaryPassword/);

    assert.equal(calls.length, operation ? 1 : 0);
    if (operation) {
      assert.equal(new URL(calls[0].url).pathname, `/api/v2/robot/business/${operation}`);
      assert.equal(JSON.parse(calls[0].data).arguments.private, false);
    }
  }
});
