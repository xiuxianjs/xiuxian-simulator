import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createResult, ResultCode, shutdownLogger } from 'alemonjs';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('万花坊预览、确认、先发 GIF、按原回执重放及上传失败兜底', async t => {
  const reference = 'r1_1_wh_myp9kc10_00aabbccddeeff1122334455';
  const common = { dailyLimit: 200000, earned: 0, remaining: 200000, maxStake: 10000, minStake: 1000, resetAt: '2026-12-07T00:00:00+08:00' };
  const result = { side: '大', stake: 5000, face: 5, won: true, return: 7500, net: 2500, streak: 7, suspicion: true };
  let replayed = false;
  let rejectImage = false;
  let reachedLimit = false;
  const { app, requests } = await gameFixture(t, request => {
    assert.match(request.path, /wanhuafang\.command$/);
    const args = request.body.arguments as Record<string, unknown>;
    if (args.action === 'home') {
      return businessEnvelope(request.bid, reachedLimit ? { ...common, state: 'limit', earned: 200000, remaining: 0, maxStake: 0 } : { ...common, state: 'home' });
    }
    if (args.action === 'select') return businessEnvelope(request.bid, { ...common, state: 'choose', side: '大' });
    if (args.action === 'preview') return businessEnvelope(request.bid, { ...common, state: 'preview', expiresAt: '2026-12-06T11:30:00+08:00', reference, side: '大', stake: 5000, profit: 2500, return: 7500 });
    assert.equal(args.reference, reference);

    return businessEnvelope(request.bid, { ...common, state: 'result', reference, result, replayed, earned: 2500, remaining: 197500 });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const send = async (text: string, privateChat = false) => {
    const event = privateChat ? app.events.privateMessage({ text, platform: 'qq-bot' }) : app.events.groupMessage({ text, platform: 'qq-bot' });
    const run = await app.dispatch(event);
    assert.deepEqual(run.errors, []);
    return run;
  };
  const pick = await send('/万花坊 押大');
  assert.ok(pick.messages[0].commands.includes('/万花坊 押大 5000'));
  assert.ok(pick.messages[0].commands.includes('/万花坊 自填 大'));
  const preview = await send('/万花坊 押大 5,000');
  assert.match(preview.messages[0].text, /7,500/);
  assert.match(preview.messages[0].text, /11:30:00 前确认/);
  const confirm = `/万花坊 确认 ${reference}`;
  assert.ok(preview.messages[0].commands.includes(confirm));
  assert.ok([...confirm].length <= 80);
  assert.deepEqual(requests[1].body.arguments, { action: 'preview', side: '大', amount: '5000' });

  const first = await send(confirm);
  assert.equal(first.messages.length, 2);
  const img = first.messages[0].nodes.find(node => node.type === 'Image');
  assert.equal(img?.type, 'Image');
  assert.match(img.value, /^base64:\/\/R0lGOD/);
  assert.match(first.messages[1].text, /本局净赚 2,500/);
  assert.doesNotMatch(first.messages[1].text, /额度|今日还能赢/);
  assert.doesNotMatch(first.messages[1].text, /掌柜起疑/);
  assert.match(first.messages[1].text, /私聊发送/);
  replayed = true;
  const replay = await send(`/万花坊 结果 ${reference}`, true);
  assert.equal(replay.messages.length, 1);
  assert.match(replay.messages[0].text, /掌柜起疑/);

  app.actions.on('message.send', request => {
    const skipped = JSON.stringify(request).includes('base64://R0lGOD');
    if (skipped) rejectImage = true;
    return [createResult(skipped ? ResultCode.Fail : ResultCode.Ok, skipped ? 'GIF rejected' : 'ok', {})];
  });
  replayed = false;
  const fallback = await send(confirm);
  assert.equal(rejectImage, true);
  assert.match(fallback.messages.at(-1)?.text ?? '', /本局净赚 2,500/);

  const open = await send('/万花坊');
  assert.doesNotMatch(open.messages[0].text, /额度|今日还能赢|200,000/);
  reachedLimit = true;
  const closed = await send('/万花坊');
  assert.match(closed.messages[0].text, /今日赢利已达 200,000 灵石上限/);
  assert.match(closed.messages[0].text, /00:00 可再入坊/);
});
