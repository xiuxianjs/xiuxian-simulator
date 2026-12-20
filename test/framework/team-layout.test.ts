import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

const access = { ok: true, realmName: '筑基初期' };
const actions = Object.fromEntries('canApply canInvite canManageMembers canReviewApplications canUseTeamMail canViewDungeon canLeave canDisband canViewInvitations'.split(' ').map(key => [key, false]));
const team = {
  teamId: 19, exists: true, leaderName: '青云', memberCount: 2, maxMembers: 6, minRealmName: '练气五层',
  target: { mode: 'dungeon', targetId: 5, name: '地渊', teamType: 'free_team' },
  isMember: true, isLeader: true, ownMembershipLeader: true,
  members: [{ userId: 12, name: '青云', isLeader: true, position: 1 }, { userId: 18, name: '白露', isLeader: false, position: 3 }],
  actions: { ...actions, canInvite: true, canManageMembers: true, canReviewApplications: true, canUseTeamMail: true, canViewDungeon: true, canLeave: true, canDisband: true }
};
const list = { items: [
  { id: 19, leaderId: 12, leaderName: '青云', memberCount: 2, maxMembers: 6, minRealmName: '练气五层' },
  { id: 21, leaderId: 22, leaderName: '流风', memberCount: 6, maxMembers: 6, minRealmName: null, atCapacity: true }
], total: 12, page: 2, pageSize: 5 };

after(() => shutdownLogger());

test('队伍查询沿用原路由、角色权限和五键，区分缺失及加载异常', async t => {
  let mode = 'leader';
  const { app, requests } = await gameFixture(t, request => {
    const data = request.path.endsWith('teams.list') ? (mode === 'empty' ? { ...list, total: 0, items: [] } : list)
      : { access, team: mode === 'empty' ? null : mode === 'orphan' ? { ...team, exists: false, actions: { ...actions, canLeave: true } }
        : mode === 'leader' ? team : { ...team, isMember: mode === 'member', isLeader: false, ownMembershipLeader: false,
          actions: { ...actions, canApply: mode === 'visitor', canUseTeamMail: mode === 'member', canLeave: mode === 'member' } } };
    return businessEnvelope(request.bid, mode === 'error' ? { malformed: true } : data);
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const [state, command] of [['leader', '/查看队伍'], ['member', '/我的队伍'], ['visitor', '/队伍信息 19'], ['full', '/队伍信息 19'], ['visitor', '/队伍信息 20'], ['orphan', '/我的队伍'], ['list', '/队伍列表 2'], ['empty', '/队伍列表'], ['empty', '/我的队伍'], ['empty', '/队伍信息 19'], ['error', '/队伍列表 2'], ['error', '/我的队伍'], ['error', '/队伍信息 19']]) {
    mode = state;
    const result = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1, `${state} ${command}`);
    const view = inspectMessage(result.messages[0].nodes);
    assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
    if (['leader', 'member', 'visitor', 'full'].includes(state) && !command.endsWith('20')) {
      assert.match(view.text, /青云 #12 · 队长[\s\S]*出战位置：1 号位/);
      assert.match(view.text, /白露 #18 · 队员[\s\S]*出战位置：3 号位/);
      assert.match(view.text, /境界门槛：练气五层/);
      assert.equal(view.commands.includes('/队伍踢出 18'), state === 'leader');
      assert.equal(view.commands.includes('/加入队伍 19'), state === 'visitor');
      assert.equal(view.commands.includes('/队伍位置设置 18 '), state === 'leader');
      assert.equal(view.commands.includes('/离开队伍'), state === 'leader' || state === 'member');
      assert.equal(view.commands.includes('/解散队伍'), state === 'leader');
      assert.equal(view.commands.includes('/设置队伍境界门槛 '), state === 'leader');
      if (state === 'leader') assert.match(view.text, /交接队长权限[\s\S]*目标位置已有队员时互换/);
      if (state === 'leader') assert.match(view.text, /继任队长[\s\S]*仅队长可操作[\s\S]*所有成员退出/);
      if (state === 'member') assert.match(view.text, /仅本人退出，其余成员继续留队/);
      if (state === 'visitor') assert.match(view.text, /自动审批或等待审核/);
    } else if (state === 'list') {
      assert.match(view.text, /青云的队伍 #19[\s\S]*队长编号：12/);
      assert.match(view.text, /流风的队伍 #21[\s\S]*人数已满/);
      for (const cmd of ['/队伍信息 19', '/队伍信息 21', '/加入队伍 19', '/队伍列表 1', '/队伍列表 3', '/我的队伍']) assert.ok(view.commands.includes(cmd), cmd);
      assert.ok(!view.commands.includes('/加入队伍 21'));
    } else if (state === 'orphan') {
      assert.match(view.text, /队伍信息已失效/);
      assert.match(view.text, /解除本人的失效成员记录/);
      assert.ok(view.commands.includes('/离开队伍'));
      assert.ok(!view.commands.includes('/解散队伍'));
    } else if (state === 'empty') {
      assert.match(view.text, /暂无队伍|还没有加入任何队伍|队伍不存在/);
      assert.doesNotMatch(view.text, /加载失败/);
    } else {
      assert.match(view.text, /加载失败/);
      assert.doesNotMatch(view.text, /暂无队伍|队伍不存在/);
      assert.ok(view.commands.includes(command));
    }
  }
  assert.equal(requests.length, 13);
});
