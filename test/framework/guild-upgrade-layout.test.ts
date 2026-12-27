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
  membership: { guildId: 12, guildName: '青云门', roleName: '副宗主', isDeputy: false, canUpgrade: true, isLeader: false },
  guild: {
    level: 2,
    leader: { userId: 2, name: '青竹' },
    spiritStone: 5000,
    spiritStoneCap: 10000,
    prestige: 250,
    prestigeCap: 500,
    veinLevel: 1,
    shopLevel: 1,
    viceLeaderCount: 1,
    viceLeaderLimit: 2,
    elderCount: 1,
    elderLimit: 2,
    memberCount: 5,
    memberCapacity: 20,
    minRealmName: null,
    notice: null,
    titles: [],
    shopAutoRefresh: { enabled: false, hours: [] },
    upgrades: [
      {
        kind: 'level',
        currentLevel: 2,
        targetLevel: 3,
        prestigeCost: 200,
        spiritStoneCost: 3000,
        prestigeMissing: 0,
        spiritStoneMissing: 0,
        status: 'ready',
        reason: ''
      },
      {
        kind: 'vein',
        currentLevel: 1,
        targetLevel: 2,
        prestigeCost: 80,
        spiritStoneCost: 4000,
        prestigeMissing: 0,
        spiritStoneMissing: 0,
        status: 'ready',
        reason: '',
        miningQuota: { current: 25, target: 40 }
      },
      {
        kind: 'shop',
        currentLevel: 1,
        targetLevel: 2,
        prestigeCost: 300,
        spiritStoneCost: 6000,
        prestigeMissing: 50,
        spiritStoneMissing: 1000,
        status: 'blocked',
        reason: '宗门资源不足'
      }
    ]
  },
  unlockLevels: { shop: 1, viceLeader: 2, elder: 1 },
  pendingApplications: 0,
  storyline: { initialized: false, allCleared: false, stageIndex: null }
};
const receipt = (kind: string, level: number, prestigeCost: number, spiritStoneCost: number, message: string) => ({
  receipt: { guildId: 12, guildName: '青云门', kind, level, prestigeCost, spiritStoneCost, message },
  message
});
const level = receipt('level', 3, 200, 3000, '【青云门】成功提升至3级！\n消耗：声望200，灵石3000');
const vein = receipt('vein', 2, 80, 4000, '【青云门】灵脉成功提升至2级！\n消耗：声望80，灵石4000\n灵石收益：采矿每小时基础入池 25 → 40 灵石');
const shop = receipt('shop', 2, 100, 1000, '【青云门】商店成功提升至2级！\n消耗：声望100，灵石1000');
const feedback = (text: string) => ({ title: '', heading: '', text, buttons: [], advice: [] });
test('宗门三种升级保留服务端报价、结算与恢复入口', async t => {
  let data: unknown;
  let reply: ReturnType<typeof feedback> | undefined;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data, reply ? [reply] : []));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    {
      cmd: '/我的宗门 管理',
      data: home,
      lines: [
        '可升级，待确认',
        '等级：2 → 3',
        '等级：1 → 2',
        '采矿每小时基础入池 25 → 40 灵石',
        '宗门声望300',
        '当前250',
        '还差：声望50、灵石1000',
        '暂不可升级'
      ],
      actions: ['/提升宗门等级', '/提升宗门灵脉', '/我的宗门'],
      absent: ['/提升宗门商店']
    },
    {
      cmd: '/我的宗门 管理',
      data: { ...home, membership: { ...home.membership, roleName: '弟子', canUpgrade: false } },
      lines: ['当前身份：弟子'],
      actions: ['/我的宗门'],
      absent: ['/提升宗门等级', '/提升宗门灵脉', '/提升宗门商店']
    },
    {
      cmd: '/提升宗门等级',
      data: level,
      lines: ['青云门 #12', '升级成功', '宗门等级 3级', '宗门声望 200', '宗门灵石 3000'],
      actions: ['/我的宗门 管理', '/我的宗门 资料']
    },
    {
      cmd: '/提升宗门灵脉',
      data: vein,
      lines: ['升级成功', '灵脉 2级', '宗门声望 80', '采矿每小时基础入池 25 → 40 灵石'],
      actions: ['/我的宗门 管理', '/宗门日常']
    },
    { cmd: '/提升宗门商店', data: shop, lines: ['升级成功', '商店 2级', '宗门灵石 1000'], actions: ['/我的宗门 管理', '/宗门商店'] },
    {
      cmd: '/提升宗门商店',
      reply: feedback('宗门资源不足。升2级需要宗门声望300、宗门灵石6000；当前声望250、灵石5000；还差声望50、灵石1000'),
      lines: ['操作未完成', '还差声望50、灵石1000'],
      actions: ['/我的宗门 管理', '/宗门日常']
    },
    { cmd: '/提升宗门等级', reply: feedback('游戏服务暂时不可用，请稍后重试。'), lines: ['结果待核对'], actions: ['/我的宗门 管理'] },
    { cmd: '/提升宗门灵脉', data: {}, lines: ['结果待核对'], actions: ['/我的宗门 管理'] }
  ];
  for (const item of cases)
    for (const priv of [true, false]) {
      data = item.data;
      reply = item.reply;
      const output = await app.dispatch(
        priv ? app.events.privateMessage({ text: item.cmd, platform: 'qq-bot' }) : app.events.groupMessage({ text: item.cmd, platform: 'qq-bot' })
      );
      assert.deepEqual(output.errors, []);
      assert.equal(output.messages.length, 1, item.cmd);
      const msg = output.messages[0];
      assert.equal(output.actions[msg.actionIndex].results?.[0].code, ResultCode.Ok);
      const v = inspectMessage(msg.nodes);
      for (const line of item.lines) assert.ok(v.text.includes(line), v.text);
      for (const action of item.actions) assert.ok(v.commands.includes(action), action + v.text);
      for (const action of item.absent ?? []) assert.ok(!v.commands.includes(action), v.text);
      assert.ok(v.commands.includes('/我的宗门'));
      assert.deepEqual(v.commands.slice(-5), globalNavigationCommands);
      if (item.lines.includes('结果待核对')) assert.ok(!v.commands.includes(item.cmd));
    }
  assert.equal(requests.length, cases.length * 2);
});
