import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import handler from '../../src/response/message/settings/res';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('我的设置四类分页可从真实路由进入，保留原设置指令及群订阅别名', async t => {
  const preferences = { dungeonBattleMode: 'auto', teamDungeonNoMental: false, meditationAutoBoost: true,
    autoApproveFriendTeam: false, hideProfile: true, confirmSpiritCrystal: 100, confirmDaoCrystal: 0,
    teamInviteEnabled: true, teamAutoAcceptInvite: 'friend' };
  let unavailable = false;
  const { app, requests } = await gameFixture(t, request => {
    assert.ok(request.path.endsWith('/settings.overview'));
    if (unavailable) throw new Error('内部错误占位词');
    const { includeGroup } = request.body.arguments as { includeGroup: boolean };
    return businessEnvelope(request.bid, {
      preferences,
      subscription: includeGroup ? { platform: 'qq-bot', channelId: 'different-group', botId: null, targetScope: 'group',
        isEnabled: true, failureCount: 2, lastDeliveryAt: null, lastError: '内部诊断占位词',
        channelState: { state: 'blocked' } } : null,
      groupSnapshot: includeGroup ? { permission: { state: 'blocked', source: 'event', updatedAt: 1 }, availability: null,
        member: { available: false, updatedAt: 1 }, previous: '', acquired: false } : null
    });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const open = async (text: string, isPrivate = true) => {
    const event = isPrivate ? app.events.privateMessage({ text, platform: 'qq-bot' }) : app.events.groupMessage({ text, platform: 'qq-bot' });
    const result = await app.dispatch(event);
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    return inspectMessage(result.messages[0].nodes);
  };
  const battle = await open('/我的设置');
  assert.match(battle.text, /秘境战法[\s\S]*状态：自动/);
  assert.ok(battle.commands.includes('/配置秘境模式 手动'));
  assert.ok(battle.commands.includes('/配置组队精力 不消耗'));
  assert.doesNotMatch(battle.text, /好友自动入队/);
  assert.ok(battle.commands.includes('/我的设置 2'));
  const cultivation = await open('/我的设置 2');
  assert.match(cultivation.text, /自动加速已开启/);
  assert.match(cultivation.text, /灵晶：≥ 100[\s\S]*道晶：关闭/);
  for (const command of ['/我的洞府', '/配置灵晶确认', '/配置道晶确认']) assert.ok(cultivation.commands.includes(command));
  const social = await open('/我的设置 社交');
  assert.match(social.text, /自动赴约[\s\S]*状态：仅好友/);
  for (const command of ['/配置好友自动审批进队 开启', '/配置接受队伍邀请 关闭', '/配置自动同意队伍邀请 仅道侣', '/配置信息隐藏 关闭']) {
    assert.ok(social.commands.includes(command));
  }
  assert.ok(!social.commands.includes('/配置自动同意队伍邀请 仅好友'));
  const personal = await open('/我的设置 通知');
  assert.match(personal.text, /在接收通知的群内查看/);
  assert.ok(!personal.commands.includes('/开启群订阅'));
  assert.ok(personal.commands.includes('/通知设置'));
  assert.ok(personal.commands.includes('/我的通知'));
  const group = await open('/群订阅', false);
  assert.match(group.text, /已订阅其他群[\s\S]*投递：平台主动通知受限/);
  assert.match(group.text, /群主动推送：已关闭/);
  assert.doesNotMatch(group.text, /内部诊断占位词|different-group/);
  assert.ok(group.commands.includes('/开启群订阅'));
  assert.ok(group.commands.includes('/关闭群订阅'));
  assert.match(group.text, /第4\/4页/);
  assert.ok(group.commands.indexOf('/我的设置 3') < group.commands.indexOf('/我的资料'));
  assert.deepEqual(requests.map(request => request.body.arguments), [
    { includeGroup: false }, { includeGroup: false }, { includeGroup: false }, { includeGroup: false }, { includeGroup: true }
  ]);
  unavailable = true;
  const failed = await open('/我的设置 3');
  assert.match(failed.text, /获取设置失败/);
  assert.ok(failed.commands.includes('/我的设置 3'));
  assert.ok(failed.commands.includes('/我的资料'));
  const skipped = await app.runHandler(handler, app.events.privateMessage({ text: '/我的设置 其他插件', platform: 'qq-bot' }));
  assert.equal(skipped.nextCalls.length, 1);
});
