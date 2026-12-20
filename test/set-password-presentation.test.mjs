import { goTestFixture } from './helpers/go-fixture.mjs';
import { gameFixture } from './framework/fixture.ts';
import { createGameRouter } from '../src/router.ts';
import { inspectMessage } from 'alemonjs/testing';
import { shutdownLogger } from 'alemonjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

after(() => shutdownLogger());

const output = goTestFixture(['test', './internal/httpapi', '-run', '^TestRobotBusinessSetPassword', '-v', '-count=1'], {
  cwd: fileURLToPath(new URL('../../xiuxian-game-server/', import.meta.url)), encoding: 'utf8'
});
const rows = [...output.matchAll(/ROBOT_SET_PASSWORD=(.+)/g)].map(match => JSON.parse(match[1]));
assert.equal(rows.length, 6);

for (const mode of ['official', 'channel']) {
  test(mode + ' password settings use the bound Auth identity and never forward passwords', async t => {
    let current;
    const { app, requests } = await gameFixture(t, request => {
      assert.ok(request.path.endsWith('/account.set-password'));
      assert.deepEqual(request.body.arguments, { private: true });
      assert.equal(request.body.messageText, '/设置密码');
      assert.ok(!JSON.stringify(request.body).includes('private-fixture'));
      const result = structuredClone(current.result);
      result.middleware.identity.bid = request.bid;
      return result;
    });
    await app.mount({ responseRouter: app.run(createGameRouter).router });
    for (const row of rows.filter(item => item.mode === mode)) {
      current = row;
      const options = { platform: 'qq-bot', text: '/设置密码 private-fixture' };
      const response = await app.dispatch(row.private ? app.events.privateMessage(options) : app.events.groupMessage(options));
      assert.equal(response.errors.length, 0);
      assert.equal(response.messages.length, 1);
      const nodes = response.messages[0].nodes;
      const view = inspectMessage(nodes);
      assert.doesNotMatch(JSON.stringify(nodes), /private-fixture/);
      if (!row.private) {
        assert.match(view.text, /私聊/);
        assert.equal(requests.length, 0);
      } else if (row.result.data.result === 'phone_required') {
        assert.ok(view.commands.includes('/绑定手机 '));
      } else {
        assert.match(view.text, /修改密码/);
        assert.ok(decodeURIComponent(JSON.stringify(nodes)).includes('https://xiuxian-simulator-auth.alemonjs.com/phone-password#ticket=' + row.result.data.ticket));
      }
    }
    assert.equal(requests.length, 2);
  });
}
