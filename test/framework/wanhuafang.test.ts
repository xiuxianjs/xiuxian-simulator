import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createResult, getConfig, ResultCode, shutdownLogger } from 'alemonjs';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('万花坊开关缺省关闭，只接受布尔值 true 并立即更新入口', async t => {
  const { app, requests } = await gameFixture(t, request => {
    if (request.path.endsWith('activity.hub')) {
      return businessEnvelope(request.bid, {
        limitedEvent: { activeCount: 0 },
        guildCompetition: { phase: 'inactive' },
        guildSecretRealmWar: { phase: 'inactive', activeStartAt: '', activeEndAt: '', maxAttackPerWeek: 0, remainingAttackCount: 0 },
        access: { hasGuild: false, canAccessOverseasIsland: false },
        newcomerVisible: false,
        giftCodesVisible: false
      });
    }
    assert.match(request.path, /wanhuafang\.command$/);

    return businessEnvelope(request.bid, { state: 'home' });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const initial = app.run(() => getConfig().value);
  const send = async (text: string, privateChat = true) => {
    const event = privateChat ? app.events.privateMessage({ text, platform: 'qq-bot' }) : app.events.groupMessage({ text, platform: 'qq-bot' });
    const run = await app.dispatch(event);
    assert.deepEqual(run.errors, []);

    return run.messages[0];
  };
  const configure = (enabled: boolean | string) => app.configure({
    ...initial,
    'xiuxian-game': { ...initial?.['xiuxian-game'], wanhuafang: { enabled } }
  });

  const closed = await send('/万花坊');
  assert.match(closed.text, /万花坊暂未开放/);
  assert.ok(closed.commands.includes('/我的活动'));
  assert.equal(requests.length, 0);
  assert.ok(!(await send('/我的活动')).commands.includes('/万花坊'));

  configure('true');
  assert.match((await send('/万花坊 猜大')).text, /万花坊暂未开放/);
  assert.equal(requests.filter(request => request.path.endsWith('wanhuafang.command')).length, 0);

  configure(true);
  assert.ok((await send('/万花坊')).commands.includes('/万花坊 猜大'));
  assert.ok((await send('/我的活动')).commands.includes('/万花坊'));
  assert.ok(!(await send('/我的活动', false)).commands.includes('/万花坊'));

  configure(false);
  assert.match((await send('/万花坊 猜小')).text, /万花坊暂未开放/);
  assert.match((await send('/万花坊 确认 r1_1_wh_myp9kc10_00aabbccddeeff1122334455')).text, /万花坊暂未开放/);
  assert.ok(!(await send('/我的活动')).commands.includes('/万花坊'));
  assert.equal(requests.filter(request => request.path.endsWith('wanhuafang.command')).length, 1);
});

test('万花坊仅限私聊，免费观象先发 GIF，重复及历史查询只发文字', async t => {
  const reference = 'r1_1_wh_myp9kc10_00aabbccddeeff1122334455';
  const result = { side: '大', face: 5, won: true, correct: 7, streak: 7, praise: true };
  let rejectImage = false;
  const { app, requests } = await gameFixture(t, request => {
    assert.match(request.path, /wanhuafang\.command$/);
    assert.equal(request.body.channelId, undefined);
    assert.match((request.body.privateTarget as { scope: string })?.scope ?? '', /^(c2c|direct)$/);
    const args = request.body.arguments as Record<string, unknown>;

    if (args.action === 'confirm') {
      assert.equal(args.reference, reference);

      return businessEnvelope(request.bid, { state: 'legacy-result', replayed: true, result: { ...result, net: 2500 } });
    }
    assert.equal(args.mode, 'observation');
    if (args.action === 'home') return businessEnvelope(request.bid, { state: 'home' });
    if (args.action === 'recent') return businessEnvelope(request.bid, { state: 'result', replayed: true, result });
    assert.deepEqual(args, { action: 'guess', mode: 'observation', side: '大' });

    return businessEnvelope(request.bid, { state: 'result', result });
  }, 200, { wanhuafang: { enabled: true } });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const send = async (text: string, privateChat = true) => {
    const event = privateChat ? app.events.privateMessage({ text, platform: 'qq-bot' }) : app.events.groupMessage({ text, platform: 'qq-bot' });
    const run = await app.dispatch(event);
    assert.deepEqual(run.errors, []);

    return run.messages;
  };
  for (const command of ['/万花坊', '/万花坊 猜大', `/万花坊 确认 ${reference}`]) {
    const group = await send(command, false);
    assert.match(group[0].text, /请私聊机器人/);
    assert.equal(group.length, 1);
    assert.equal(requests.length, 0);
  }
  const home = await send('/万花坊');
  assert.match(home[0].text, /免费参与/);
  assert.ok(home[0].commands.includes('/万花坊 猜大'));
  assert.ok(home[0].commands.includes('/万花坊 猜小'));
  const first = await send('/万花坊 猜大');
  assert.equal(first.length, 2);
  const img = first[0].nodes.find(node => node.type === 'Image');
  assert.equal(img?.type, 'Image');
  assert.match(img.value, /^base64:\/\/R0lGOD/);
  assert.match(first[1].text, /累计猜中 7 次/);
  assert.match(first[1].text, /连着看准了 7 象/);
  assert.doesNotMatch(first[1].text, /灵石|净赚|额度/);

  const replay = await send('/万花坊 最近结果');
  assert.equal(replay.length, 1);
  assert.match(replay[0].text, /玉骰停在 5 点/);
  const legacy = await send(`/万花坊 确认 ${reference}`);
  assert.equal(legacy.length, 1);
  assert.match(legacy[0].text, /原灵石变动 \+2,500/);

  app.actions.on('message.send', request => {
    const skipped = JSON.stringify(request).includes('base64://R0lGOD');
    if (skipped) rejectImage = true;

    return [createResult(skipped ? ResultCode.Fail : ResultCode.Ok, skipped ? 'GIF rejected' : 'ok', {})];
  });
  const fallback = await send('/万花坊 猜大');
  assert.equal(rejectImage, true);
  assert.match(fallback.at(-1)?.text ?? '', /累计猜中 7 次/);
});
