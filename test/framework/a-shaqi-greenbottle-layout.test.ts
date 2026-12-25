import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());

test('煞气气泡展示当前数值、消散、杀神榜状态与洗煞入口', async t => {
  let data: Record<string, unknown> = {
    shaQi: 12,
    killGodThreshold: 50,
    dailyDecayAmount: 3,
    jinpenReduceAmount: 5,
    onKillGodList: true
  };
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));

  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const open = async (text: string) => {
    const result = await app.dispatch(app.events.groupMessage({ text, platform: 'qq-bot' }));

    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    return { result, view: inspectMessage(result.messages[0].nodes) };
  };
  const active = await open('/煞气');

  assert.equal(requests.length, 1);
  assert.ok(requests[0].path.endsWith('/pvp.sha-qi'));
  assert.ok(requests[0].idempotencyKey);
  assert.ok(active.view.text.includes('煞气：12 · 已入杀神榜'), active.view.text);
  assert.ok(active.view.text.includes('每日消散：3'));
  assert.ok(active.view.text.includes('金盆×1 · 煞气-5'));
  for (const command of ['/悬赏榜', '/杀神榜', '/消耗 金盆 1', '/打劫记录', '/悬赏', '/仇人']) assert.ok(active.view.commands.includes(command), command);
  assert.deepEqual(active.view.commands.slice(-5), globalNavigationCommands);
  assert.equal(active.result.actions[active.result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);

  data = { ...data, shaQi: 0, onKillGodList: false };
  const calm = await open('/煞气');

  assert.ok(calm.view.text.includes('煞气：0'));
  assert.ok(!calm.view.text.includes('已入杀神榜'));
  assert.ok(!calm.view.commands.includes('/消耗 金盆 1'));
  assert.deepEqual(calm.view.commands.slice(-5), globalNavigationCommands);
});

test('小绿瓶存储引导与存储回执保留原成本口径、数量与入口', async t => {
  const capacity = { experienceCost: 1000, maxAvailable: 3, canStore: true };
  let answer: unknown = capacity;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, answer));

  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const open = async (text: string) => {
    const result = await app.dispatch(app.events.groupMessage({ text, platform: 'qq-bot' }));

    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    return inspectMessage(result.messages[0].nodes);
  };
  const guide = await open('/小绿瓶存储');

  assert.ok(guide.text.includes('当境界达到版本上限且修为溢出时'));
  assert.ok(guide.text.includes('每 1000 修为 = 1 瓶小绿瓶'));
  assert.ok(guide.text.includes('当前可存储：3 瓶'));
  for (const command of ['/小绿瓶存储 1', '/小绿瓶存储 10', '/小绿瓶存储 3']) assert.ok(guide.commands.includes(command), command);

  answer = { success: true, message: '已存入', experienceCost: 1000, converted: 1, totalBottles: 5, remainingExp: 500 };
  const stored = await open('/小绿瓶存储 2');

  assert.deepEqual(requests.at(-1)?.body.arguments, { count: 2 });
  assert.ok(requests.at(-1)?.path.endsWith('/green-bottle.store'));
  assert.ok(stored.text.includes('存储成功'));
  assert.ok(stored.text.includes('获得小绿瓶：1 瓶'));
  assert.ok(stored.text.includes('（溢出修为最多可转 1 瓶）'));
  assert.ok(stored.text.includes('当前小绿瓶：5 瓶'));
  assert.ok(stored.text.includes('剩余修为：500'));
  assert.ok(stored.commands.includes('/小绿瓶存储'));
  assert.deepEqual(stored.commands.slice(-5), globalNavigationCommands);

  answer = { success: false, message: '溢出修为不足', experienceCost: 1000 };
  const failed = await open('/小绿瓶存储 2');

  assert.ok(failed.text.includes('溢出修为不足'));
  assert.ok(failed.text.includes('小绿瓶存储 ❌'));
  assert.ok(failed.commands.includes('/小绿瓶存储'));

  answer = capacity;
  const invalid = await open('/小绿瓶存储 0');

  assert.ok(invalid.text.includes('数量必须为正整数'));
  assert.ok(invalid.text.includes('每 1000 修为可转换 1 瓶小绿瓶'));
  assert.ok(invalid.commands.includes('/小绿瓶存储'));
  assert.deepEqual(invalid.commands.slice(-5), globalNavigationCommands);
});
