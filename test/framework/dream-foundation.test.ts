import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('一梦筑基从服用预览到原按钮确认及重复回执', async t => {
  const reference = 'r1_3w5e11264sgsf_df_1y2p0ij32e8e7_00aabbccddeeff1122334455';
  const view = { currentRealm: '炼气十二层', targetRealm: '筑基初期', foundationPrefix: '天道', maxAttributeBonus: 3 };
  const { app, requests } = await gameFixture(t, request => {
    assert.ok(request.path.endsWith('/items.consume'));
    const args = request.body.arguments as { mode?: unknown };
    const confirmed = args.mode === 'dream-foundation-confirm';
    return businessEnvelope(request.bid, {
      outcome: confirmed ? 'dream_foundation_confirmed' : 'dream_foundation_preview',
      message: confirmed ? '一梦筑基使用成功' : '一梦筑基使用预览',
      dreamFoundation: confirmed ? view : { ...view, confirmationRef: reference }
    });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });

  const send = async (text: string) => {
    const result = await app.dispatch(app.events.groupMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const [message] = result.messages;

    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    return inspectMessage(message.nodes);
  };

  const preview = await send('/服用 一梦筑基');
  assert.match(preview.text, /炼气十二层/);
  assert.match(preview.text, /天道筑基初期/);
  assert.match(preview.text, /永久属性上限 \+3%/);
  assert.match(preview.text, /确认后不可撤回/);
  assert.ok(preview.commands.includes('/储物袋 道具'));
  const confirm = preview.commands.find(command => command.startsWith('/确认筑基 '));

  assert.equal(confirm, `/确认筑基 ${reference}`);
  assert.ok([...confirm].length <= 80);
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await send(confirm);

    assert.match(result.text, /已晋升天道筑基初期/);
    assert.ok(result.commands.includes('/储物袋 道具'));
  }
  const invalid = await send(confirm.slice(0, -1));

  assert.match(invalid.text, /原确认无法读取/);
  assert.deepEqual(requests.map(request => request.body.arguments), [
    { itemName: '一梦筑基', quantity: 1 },
    { mode: 'dream-foundation-confirm', confirmationRef: reference },
    { mode: 'dream-foundation-confirm', confirmationRef: reference }
  ]);
});

const wireFixture = process.env.XIUXIAN_DREAM_FOUNDATION_WIRE_FIXTURE;
const botArtifact = process.env.XIUXIAN_DREAM_FOUNDATION_BOT_ARTIFACT;

test('Go 实际回执通过 QQ 构建产物完成一梦筑基确认', { skip: !wireFixture || !botArtifact }, async t => {
  assert.ok(wireFixture && botArtifact);
  const wire = JSON.parse(readFileSync(wireFixture, 'utf8')) as unknown[];
  const { default: handler } = await import(pathToFileURL(botArtifact).href);
  let next = 0;
  const { app, requests } = await gameFixture(t, request => {
    assert.ok(request.path.endsWith('/items.consume'));
    assert.ok(next < wire.length);
    return businessEnvelope(request.bid, wire[next++]);
  });

  const send = async (text: string) => {
    const result = await app.runHandler(handler, app.events.groupMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const [message] = result.messages;
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    return inspectMessage(message.nodes);
  };

  const preview = await send('/服用 一梦筑基');
  assert.match(preview.text, /筑基初期 · 无筑基品质/);
  const confirm = preview.commands.find(command => command.startsWith('/确认筑基 '));
  assert.ok(confirm && [...confirm].length <= 80);
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await send(confirm);
    assert.match(result.text, /已晋升筑基初期 · 无筑基品质/);
    assert.ok(result.commands.includes('/储物袋 道具'));
  }
  assert.equal(next, wire.length);
  assert.deepEqual(requests.map(request => request.body.arguments), [
    { itemName: '一梦筑基', quantity: 1 },
    ...Array.from({ length: 2 }, () => ({ mode: 'dream-foundation-confirm', confirmationRef: confirm.split(' ')[1] }))
  ]);
});
