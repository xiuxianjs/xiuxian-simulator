import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());
const home = {
  hasGuild: true,
  access: { canCreateOrApplyGuild: true, canCreateGuild: true },
  membership: { guildId: 12, guildName: '青云门', roleName: '宗主', isDeputy: false, canUpgrade: true, isLeader: true },
  guild: {
    level: 3,
    leader: { userId: 9, name: '青竹' },
    spiritStone: 1200,
    spiritStoneCap: 1000,
    prestige: 250,
    prestigeCap: 200,
    veinLevel: 1,
    shopLevel: 1,
    viceLeaderCount: 1,
    viceLeaderLimit: 2,
    elderCount: 1,
    elderLimit: 3,
    memberCount: 8,
    memberCapacity: 20,
    minRealmName: '筑基初期',
    notice: '道友共修',
    titles: ['同心'],
    shopAutoRefresh: { enabled: false, hours: [] }
  },
  unlockLevels: { shop: 2, viceLeader: 2, elder: 2 },
  pendingApplications: 2,
  storyline: { initialized: true, allCleared: false, stageIndex: 3 }
};
const noGuild = { ...home, hasGuild: false, membership: null, guild: null };
const list = {
  result: {
    guilds: [
      { id: 12, name: '青云门', intro: '门规清正', memberCount: 8, levelId: 3, level: 3, minRealmName: '筑基初期', titles: ['同心'] },
      { id: 13, name: '长青门', intro: null, memberCount: 2, levelId: 1, level: 1, minRealmName: null, titles: [] }
    ],
    total: 6,
    currentPage: 1,
    totalPages: 2
  },
  canCreateOrApplyGuild: true,
  redirected: false
};
const reaction = (text: string, buttons: { label: string; command: string }[] = []) => ({ title: '宗门', heading: '', text, buttons, advice: [] });
test('宗门主页、资料、演武、议事和宗门列表保持身份权限、服务端事实及五键', async t => {
  let data: unknown;
  let feedback: ReturnType<typeof reaction> | undefined;
  const { app, requests } = await gameFixture(t, req => {
    if (req.path.endsWith('/online-encounter.check'))
      return businessEnvelope(req.bid, {
        triggered: false,
        pending: null,
        nextCheckAt: '2030-01-01T00:00:00Z',
        nextGameDayAt: '2030-01-01T00:00:00Z',
        quotaExhausted: false
      });
    return businessEnvelope(req.bid, data, feedback ? [feedback] : []);
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    {
      cmd: '/我的宗门',
      data: home,
      lines: [
        '青云门 #12',
        '已加入宗门',
        '身份：宗主',
        '等级：3级',
        '宗主：青竹 #9',
        '成员人数：8/20',
        '入宗要求：筑基初期及以上',
        '灵石：1200/1000',
        '声望：250/200'
      ],
      actions: ['/我的宗门 资料', '/我的宗门 活动', '/我的宗门 管理', '/宗门审核', '/宗门日常', '/排行榜 宗门榜', '/宗门列表']
    },
    {
      cmd: '/我的宗门 资料',
      data: home,
      lines: ['宗门志', '青云门 #12', '宗主：青竹 #9', '成员人数：8/20', '入宗要求：筑基初期及以上'],
      actions: ['/宗门简介', '/宗门公告', '/宗门日志', '/退出宗门', '/我的宗门']
    },
    { cmd: '/我的宗门 活动', data: home, lines: ['主线战况：第3关'], actions: ['/宗门主线', '/灵脉攻防战', '/宗门成员列表'] },
    {
      cmd: '/我的宗门 管理',
      data: { ...home, membership: { ...home.membership, roleName: '弟子', isLeader: false, canUpgrade: false } },
      lines: ['身份：弟子', '宗门事务由宗主、副宗主与长老主持'],
      actions: ['/我的宗门'],
      absent: ['/宗门审核', '/宗主转让', '/解散宗门']
    },
    {
      cmd: '/我的宗门',
      data: { ...noGuild, access: { canCreateOrApplyGuild: true, canCreateGuild: false } },
      lines: ['尚未加入宗门', '等待宗门审核'],
      actions: ['/宗门列表', '/我的申请', '/我的资料'],
      absent: ['/创建宗门']
    },
    { cmd: '/查看势力', data: noGuild, lines: ['尚未加入宗门'], actions: ['/创建宗门', '/宗门列表'] },
    { cmd: '/我的宗门', data: {}, lines: ['宗门信息加载失败'], actions: ['/我的宗门', '/我的资料'] },
    {
      cmd: '/宗门列表',
      data: list,
      lines: ['青云门 #12', '等级：3级 · 人数：8', '入宗要求：筑基初期及以上', '门规清正', '长青门 #13', '无额外境界要求'],
      actions: ['/加入宗门 12', '/创建宗门', '/我的申请', '/宗门列表 2', '/我的宗门']
    },
    {
      cmd: '/宗门列表 99',
      data: { ...list, redirected: true, result: { ...list.result, currentPage: 2 } },
      lines: ['页码超出范围，已自动跳转到最后一页（第 2 页）'],
      actions: ['/宗门列表 1', '/我的宗门']
    },
    { cmd: '/宗门列表', data: { ...list, canCreateOrApplyGuild: false }, lines: ['青云门'], actions: ['/我的宗门'], absent: ['/加入宗门 12', '/创建宗门'] },
    {
      cmd: '/宗门列表',
      data: { ...list, result: { guilds: [], total: 0, currentPage: 1, totalPages: 0 } },
      lines: ['当前还没有任何宗门创建'],
      actions: ['/创建宗门', '/我的宗门']
    },
    { cmd: '/宗门列表 99', data: { ...list, result: null, redirected: true }, lines: ['宗门列表加载失败'], actions: ['/宗门列表 99', '/我的宗门'] },
    {
      cmd: '/宗门列表',
      feedback: reaction('需达到炼气六层后开放宗门'),
      lines: ['宗门列表尚未开放'],
      actions: ['/我的境界', '/我的宗门'],
      absent: ['/创建宗门']
    },
    { cmd: '/宗门列表', data: {}, lines: ['宗门列表加载失败'], actions: ['/宗门列表 1', '/我的宗门'] }
  ];
  for (const item of cases)
    for (const priv of [true, false]) {
      data = item.data;
      feedback = item.feedback;
      const result = await app.dispatch(
        priv ? app.events.privateMessage({ text: item.cmd, platform: 'qq-bot' }) : app.events.groupMessage({ text: item.cmd, platform: 'qq-bot' })
      );
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1, item.cmd);
      const output = result.messages[0];
      assert.equal(result.actions[output.actionIndex].results?.[0].code, ResultCode.Ok);
      const view = inspectMessage(output.nodes);
      for (const line of item.lines) assert.ok(view.text.includes(line), view.text);
      for (const action of item.actions) assert.ok(view.commands.includes(action), action + view.text);
      for (const action of item.absent ?? []) assert.ok(!view.commands.includes(action), view.text);
      assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
      assert.ok(view.commands.every(command => [...command].length <= 80));
    }
  assert.equal(requests.filter(req => !req.path.endsWith('/online-encounter.check')).length, cases.length * 2);
});
