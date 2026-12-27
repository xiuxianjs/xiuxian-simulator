import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(shutdownLogger);
const line = {
  key: '攻',
  name: '个人·攻',
  level: 0,
  maxLevel: 5,
  effectText: '自身物攻 +0.0%',
  nextEffectText: '自身物攻 +1.0%',
  nextCostContribution: 200,
  nextCostPrestige: null,
  nextCostSpiritStone: null,
  missingContribution: 50
};
const state = {
  guildId: 1,
  guildName: '青云',
  guildLevel: 2,
  prestige: 40,
  spiritStone: 4000,
  contributionPoints: 150,
  unlocked: true,
  teamMaxLevel: 3,
  personalMaxLevel: 5,
  canUpgradeTeam: true,
  team: [
    {
      ...line,
      name: '战阵·攻',
      maxLevel: 3,
      nextCostContribution: null,
      nextCostPrestige: 50,
      nextCostSpiritStone: 5000,
      missingPrestige: 10,
      missingSpiritStone: 1000
    }
  ],
  personal: [line, { ...line, key: '守', name: '个人·守', level: 5, nextCostContribution: null, nextEffectText: undefined, missingContribution: undefined }]
};
const overview = '/宗门战备';
const personal = '/宗门战备 个人 攻';
const team = '/宗门战备 团队 攻';
const failure = (text: string) => ({ title: '', heading: '', text, buttons: [], advice: [] });
test('战备按报价、权限及上限控制升级入口，保留群聊和私聊底栏', async t => {
  let data: unknown;
  let reply: ReturnType<typeof failure> | undefined;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data, reply ? [reply] : []));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    {
      cmd: overview,
      data: state,
      lines: ['还差：声望10、灵石1000', '还差：贡献点50', '个人贡献点：150', '升级后：自身物攻 +1.0%', '已达当前宗门等级上限'],
      actions: ['/宗门日常'],
      absent: [personal, team, '/宗门战备 个人 守']
    },
    {
      cmd: overview,
      data: { ...state, canUpgradeTeam: false, team: [{ ...state.team[0], missingPrestige: 0, missingSpiritStone: 0 }] },
      lines: ['仅副宗主及以上'],
      absent: [team]
    },
    {
      cmd: overview,
      data: { ...state, personal: [{ ...line, nextCostContribution: 0, missingContribution: 0 }] },
      lines: ['下一级消耗：贡献点0'],
      actions: [personal]
    },
    {
      cmd: personal,
      reply: failure('贡献点不足，升级个人·攻需200贡献点，现有150，还差50'),
      lines: ['状态：贡献点不足', '现有150，还差50'],
      actions: [overview, '/宗门日常'],
      absent: [personal]
    },
    { cmd: team, reply: failure('战阵·攻已满级。'), lines: ['状态：已达上限'], actions: [overview], absent: [team] },
    { cmd: team, reply: failure('只有副宗主及以上方可升级团队战阵。'), lines: ['操作受限'], actions: [overview], absent: [team] },
    { cmd: personal, data: {}, lines: ['结果待核对'], actions: [overview], absent: [personal] },
    { cmd: overview, data: {}, lines: ['加载失败'], actions: [overview] },
    {
      cmd: personal,
      data: {
        branch: '个人',
        key: '攻',
        name: '个人·攻',
        newLevel: 1,
        effectText: '自身物攻 +1.0%',
        costText: '200贡献点',
        contributionPoints: 0,
        prestige: null,
        spiritStone: null
      },
      lines: ['升级成功', '剩余贡献点：0'],
      actions: [overview],
      absent: [personal]
    }
  ];
  for (const item of cases)
    for (const priv of [true, false]) {
      data = item.data;
      reply = item.reply;
      const event = { text: item.cmd, platform: 'qq-bot' as const };
      const result = await app.dispatch(priv ? app.events.privateMessage(event) : app.events.groupMessage(event));
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1);
      const msg = result.messages[0];
      assert.equal(result.actions[msg.actionIndex].results?.[0].code, ResultCode.Ok);
      const view = inspectMessage(msg.nodes);
      for (const line of item.lines) assert.ok(view.text.includes(line), view.text);
      for (const action of item.actions ?? []) assert.ok(view.commands.includes(action), view.text);
      for (const action of item.absent ?? []) assert.ok(!view.commands.includes(action), view.text);
      assert.ok(view.commands.includes('/我的宗门'));
      assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
    }
  assert.equal(requests.length, cases.length * 2);
});
