import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { createResult, ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { BrowserManager } from 'jsxp';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });

for (const isPrivate of [false, true]) {
  test(`战力对比选人、切换目标与隐藏资料回执 ${isPrivate ? '私聊' : '群聊'}`, async t => {
    const { app, requests } = await gameFixture(t, request => {
      const args = request.body.arguments as Record<string, unknown>;

      return businessEnvelope(request.bid, args.target ? { status: 'hidden' } : { targetSuggestions: [42] });
    });
    let mention = false;
    app.actions.on('mention.get', () => [createResult(ResultCode.Ok, 'Test mentions', mention ? [{ UserId: 'target-bid', IsBot: false }] : [])]);
    await app.mount({ responseRouter: router });
    const send = async (text: string) => {
      const options = { text, platform: 'qq-bot' };
      const result = await app.dispatch(isPrivate ? app.events.privateMessage(options) : app.events.groupMessage(options));

      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1);
      assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);

      return inspectMessage(result.messages[0].nodes);
    };

    const chooser = await send('/战力对比');
    assert.ok(chooser.commands.includes('/我的资料'));
    assert.ok(chooser.commands.includes('/战力对比 42'));
    assert.ok(chooser.commands.some(command => command.trimEnd() === '/战力对比'));
    const hidden = await send('/战力对比 42');
    assert.match(hidden.text, /已隐藏资料/);
    assert.ok(hidden.commands.includes('/我的资料'));
    assert.ok(hidden.commands.includes('/战力对比'));
    assert.equal(requests.filter(request => request.path.endsWith('/profile.powerComparison')).length, 2);
    assert.deepEqual(requests.at(-1)?.body.arguments, { target: { uid: 42 }, suggestTargets: true });
    mention = true;
    await send('/战力对比');
    assert.deepEqual(requests.at(-1)?.body.arguments, { target: { bid: 'target-bid' }, suggestTargets: true });
  });
}

test('战力对比成功只发送报告图片', async t => {
  const image = Buffer.from('offline-generated-report');
  const render = t.mock.method(BrowserManager.prototype, 'render', async (_html, _options) => image);
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, {
    status: 'ready',
    self: { uid: 1, name: '青岚', realm: '炼气一层', power: 100 },
    target: { uid: 42, name: '白鹭', realm: '炼气一层', power: 90 },
    powerDelta: 10,
    panel: [{ label: '生命值', self: 120, target: 110, delta: 10 }],
    sources: [{ label: '境界基础', self: 100, target: 90, delta: 10, selfShare: 100, targetShare: 100 }],
    training: [],
    drivers: [{ label: '境界基础', self: 100, target: 90, delta: 10 }]
  }));
  await app.mount({ responseRouter: router });
  const result = await app.dispatch(app.events.groupMessage({ text: '/战力对比 42', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(render.mock.callCount(), 1);
  const [html, options] = render.mock.calls[0].arguments;
  assert.match(html, /id="root"/);
  assert.equal(options?.selector, '#root');
  assert.equal(result.messages.length, 1);
  assert.deepEqual(result.messages[0].nodes, [{ type: 'Image', value: `base64://${image.toString('base64')}` }]);
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
});
