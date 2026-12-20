import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { businessEnvelope, gameFixture } from './fixture';
import { createGameRouter } from '../../src/router';

after(() => shutdownLogger());

for (const server of ['official', 'channel']) {
  test('绑定手机只在私聊请求，并且不回显输入 ' + server, async t => {
    const { app, requests } = await gameFixture(t, request => {
      assert.ok(request.path.endsWith('/account.bind-phone'));
      const args = request.body.arguments as { private: boolean; value: string };
      assert.equal(request.body.messageText, '/绑定手机');
      assert.equal(args.private, true);
      return businessEnvelope(request.bid, { uid: 1, server, result: args.value.length === 11 ? 'sent' : 'bound' });
    });
    await app.mount({ responseRouter: app.run(createGameRouter).router });
    const send = async (value: string, privateChat = true) => {
      const params = { text: '/绑定手机 ' + value, platform: 'qq-bot' };
      const result = await app.dispatch(privateChat ? app.events.privateMessage(params) : app.events.groupMessage(params));
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1);
      const view = inspectMessage(result.messages[0].nodes);
      assert.ok(!JSON.stringify(view).includes(value));
      return view.text;
    };
    assert.match(await send('13800000000', false), /私聊/);
    assert.match(await send('12345'), /手机号/);
    assert.equal(requests.length, 0);
    assert.match(await send('13800000000'), /验证码已发送/);
    const result = await send('123456');
    assert.match(result, /手机号绑定成功/);
    assert.match(result, server === 'official' ? /官服/ : /世界服/);
    assert.deepEqual(requests.map(r => (r.body.arguments as { value: string }).value), ['13800000000', '123456']);
  });
}
