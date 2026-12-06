import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('地渊详情只显示地渊岩猿的绝对概率和境界', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
    outcome: 'result',
    data: {
      id: 14, name: '地渊', isSingle: true, typeLabel: '秘境', realmLimit: '化神初期', spiritCost: 90, guildContributionCost: 0,
      minPlayers: 1, usedToday: 0, dailyLimit: 10, freeUsed: 0, freeLimit: 1, freeRemaining: 1, expReward: 100,
      currencyDrops: [], skillDrops: [], materialDrops: [], hasCleared: true, firstClearReward: null,
      outputMultiplier: null, outputAddPct: null, inTeam: false,
      spiritPetDrops: [
        { name: '地渊岩猿', realmName: '化神初期', dropRateBps: 1000, naturalTalent: { primary: 'life', secondary: 'magicDefense', primaryPercent: 12, secondaryPercent: 9, generalPercent: 7 }, bloodlineWeights: [3600, 3000, 2000, 1400] }
      ]
    }
  }));
  await app.mount({ responseRouter: router });

  const result = await app.dispatch(app.events.privateMessage({ text: '/秘境详情 地渊', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(requests[0].path, '/api/v2/robot/business/dungeon.detail');
  assert.equal(result.messages.length, 1);
  assert.match(result.messages[0].text, /每人每轮最多 1 只/);
  assert.match(result.messages[0].text, /地渊岩猿[\s\S]*?境界：化神初期[\s\S]*?每轮灵宠掉率：10%/);
  assert.doesNotMatch(result.messages[0].text, /裂岩兽/);
  assert.match(result.messages[0].text, /主偏：生命 \+12% · 副偏：法防 \+9% · 其余四项 \+7%/);
  assert.match(result.messages[0].text, /掉出灵宠后的血脉分布：凡 36% · 灵 30% · 珍 20% · 奇 14%/);
  assert.ok(result.messages[0].commands.includes('/扫荡秘境 地渊'));
});

test('我的队伍显示队员灵宠站位、空位和暂时不能出战的原因', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
    access: { ok: true, realmName: '筑基初期' },
    team: {
      teamId: 10, exists: true, leaderName: '甲', memberCount: 3, maxMembers: 3, minRealmName: null, target: null,
      isMember: true, isLeader: true, ownMembershipLeader: true,
      actions: {
        canApply: false, canInvite: false, canManageMembers: true, canReviewApplications: true,
        canUseTeamMail: true, canViewDungeon: true, canLeave: true, canDisband: true, canViewInvitations: false
      },
      members: [
        { userId: 1, name: '甲', isLeader: true, position: 1, spiritPet: { name: '返祖赤霞', position: 4 } },
        { userId: 2, name: '乙', isLeader: false, position: 2, spiritPet: {} },
        { userId: 3, name: '丙', isLeader: false, position: 3, spiritPet: { reason: '正在其他战斗中' } }
      ]
    }
  }));
  await app.mount({ responseRouter: router });

  const result = await app.dispatch(app.events.privateMessage({ text: '/我的队伍', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(requests[0].path, '/api/v2/robot/business/teams.overview');
  assert.equal(result.messages.length, 1);
  assert.match(result.messages[0].text, /返祖赤霞 · 4 号位/);
  assert.match(result.messages[0].text, /乙[\s\S]*?灵宠：不出战/);
  assert.match(result.messages[0].text, /丙[\s\S]*?灵宠：不出战（正在其他战斗中）/);
});
