import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createResult, getConfig, ResultCode, shutdownLogger } from 'alemonjs';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());
const wallet = { remaining: 200000, minStake: 1000, maxStake: 10000, resetAt: '2026-12-18T00:00:00+08:00' };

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

    return businessEnvelope(request.bid, { ...wallet, state: 'home' });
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
  assert.match((await send('/万花坊 押大')).text, /万花坊暂未开放/);
  assert.equal(requests.filter(request => request.path.endsWith('wanhuafang.command')).length, 0);

  configure(true);
  assert.ok((await send('/万花坊')).commands.includes('/万花坊 押大'));
  assert.ok((await send('/我的活动')).commands.includes('/万花坊'));
  assert.ok(!(await send('/我的活动', false)).commands.includes('/万花坊'));

  configure(false);
  assert.match((await send('/万花坊 押小')).text, /万花坊暂未开放/);
  assert.match((await send('/万花坊 确认 r1_1_wh_myp9kc10_00aabbccddeeff1122334455')).text, /万花坊暂未开放/);
  assert.ok(!(await send('/我的活动')).commands.includes('/万花坊'));
  assert.equal(requests.filter(request => request.path.endsWith('wanhuafang.command')).length, 1);
});

test('万花坊仅限私聊，确认结算先发 GIF，重复及历史查询只发文字', async t => {
  const reference = 'r1_1_wh_myp9kc10_00aabbccddeeff1122334455';
  const result = { side: '大', face: 5, won: true, net: 2500, return: 7500, streak: 7, suspicion: true };
  let rejectImage = false;
  const { app, requests } = await gameFixture(t, request => {
    assert.match(request.path, /wanhuafang\.command$/);
    assert.equal(request.body.channelId, undefined);
    assert.match((request.body.privateTarget as { scope: string })?.scope ?? '', /^(c2c|direct)$/);
    const args = request.body.arguments as Record<string, unknown>;

    if (args.action === 'home') return businessEnvelope(request.bid, { ...wallet, state: 'home' });
    if (args.action === 'recent') return businessEnvelope(request.bid, { ...wallet, state: 'result', replayed: true, result });
    if (args.action === 'preview') {
      assert.deepEqual(args, {action:'preview',side:'大',amount:'5000'});
      return businessEnvelope(request.bid,{...wallet,state:'preview',side:'大',reference,stake:5000,return:7500,profit:2500,expiresAt:wallet.resetAt});
    }
    assert.deepEqual(args,{action:'confirm',reference});
    return businessEnvelope(request.bid, { ...wallet,state: 'result', result });
  }, 200, { wanhuafang: { enabled: true } });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const send = async (text: string, privateChat = true) => {
    const event = privateChat ? app.events.privateMessage({ text, platform: 'qq-bot' }) : app.events.groupMessage({ text, platform: 'qq-bot' });
    const run = await app.dispatch(event);
    assert.deepEqual(run.errors, []);

    return run.messages;
  };
  for (const command of ['/万花坊', '/万花坊 押大', `/万花坊 确认 ${reference}`]) {
    const group = await send(command, false);
    assert.match(group[0].text, /请私聊机器人/);
    assert.equal(group.length, 1);
    assert.equal(requests.length, 0);
  }
  const home = await send('/万花坊');
  assert.match(home[0].text, /灵石/);
  assert.ok(home[0].commands.includes('/万花坊 押大'));
  assert.ok(home[0].commands.includes('/万花坊 押小'));
  const preview = await send('/万花坊 押大 5000');
  assert.ok(preview[0].commands.includes(`/万花坊 确认 ${reference}`));
  assert.match(preview[0].text,/5,000/);
  const first = await send(`/万花坊 确认 ${reference}`);
  assert.equal(first.length, 2);
  const img = first[0].nodes.find(node => node.type === 'Image');
  assert.equal(img?.type, 'Image');
  assert.match(img.value, /^base64:\/\/R0lGOD/);
  assert.match(first[1].text, /本局净赚 2,500/);
  assert.match(first[1].text, /连胜/);


  const replay = await send('/万花坊 最近结果');
  assert.equal(replay.length, 1);
  assert.match(replay[0].text, /开出 5 点/);
  app.actions.on('message.send', request => {
    const skipped = JSON.stringify(request).includes('base64://R0lGOD');
    if (skipped) rejectImage = true;

    return [createResult(skipped ? ResultCode.Fail : ResultCode.Ok, skipped ? 'GIF rejected' : 'ok', {})];
  });
  const fallback = await send(`/万花坊 确认 ${reference}`);
  assert.equal(rejectImage, true);
  assert.match(fallback.at(-1)?.text ?? '', /本局净赚 2,500/);
});
