import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());
const daily = {
  guildId: 1,
  guildName: '青云',
  contributionPoints: 50,
  dailyActivity: 45,
  dailyActivityMax: 45,
  dailyMiningCount: 0,
  dailyExchangeCount: 0,
  prestigeRemaining: 3,
  miningText: '未开始',
  checkinDone: true,
  dailyWorshipDone: false,
  dailyStorylineDone: false,
  dailyTasks: ['checkin', 'mining', 'exchange', 'worship', 'storyline'].map(key => ({
    key,
    line: key,
    actionLabel: '执行',
    actionAvailable: key === 'mining'
  })),
  claimAllAvailable: true,
  milestones: [
    { id: 1, threshold: 10, description: '贡献点 ×2', claimed: true, canClaim: false },
    { id: 2, threshold: 40, description: '灵石 ×100', claimed: false, canClaim: true },
    { id: 3, threshold: 50, description: null, rewardSpiritStone: 20, rewardContribution: 5, rewardPrestige: 1, claimed: false, canClaim: false }
  ]
};
const single = '/领取宗门日活奖励 2';
const all = '/一键领取宗门日活奖励';
const stipend = '/领取宗门俸禄';
const refusal = (text: string) => ({ title: '', heading: '', text, buttons: [], advice: [] });
test('宗门任务与领取回执按服务端状态展示，群聊和私聊均保留底栏', async t => {
  let data: unknown;
  let reply: ReturnType<typeof refusal> | undefined;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data, reply ? [reply] : []));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    {
      cmd: '/宗门任务',
      data: daily,
      lines: ['今日活跃度：45/45', '【已领取】 10点：贡献点 ×2', '🎁 40点：灵石 ×100', '【未达标】 50点：宗门灵石 ×20、贡献点 ×5、宗门声望 ×1'],
      actions: [all, '/一键日常', '/宗门采矿', '/宗门周常'],
      absent: [single, '/领取宗门日活奖励 1', '/领取宗门日活奖励 3', '/宗门签到']
    },
    { cmd: '/宗门日常', data: { ...daily, claimAllAvailable: false }, lines: ['🎁 40点：灵石 ×100', '批领暂不可用'], absent: [single, all, '/一键日常'] },
    { cmd: '/宗门日常', data: { ...daily, claimAllAvailable: false, milestones: [] }, lines: ['暂无活跃度奖励'], absent: [single, all, '/一键日常'] },
    ...['领取', '查看采矿'].map(actionLabel => ({
      cmd: '/宗门日常',
      data: { ...daily, dailyTasks: daily.dailyTasks.map(task => task.key === 'mining' ? { ...task, actionLabel } : task) },
      lines: ['今日活跃度'],
      actions: ['/一键日常'],
      absent: ['/宗门采矿']
    })),
    ...['start', 'collect', undefined, 'claim'].map(miningAction => ({
      cmd: '/宗门周常',
      data: {
        ...daily, miningAction: miningAction === 'claim' ? undefined : miningAction, todayCheckinDone: true,
        claimAllAvailable: miningAction === 'claim', milestones: miningAction === 'claim' ? daily.milestones : [daily.milestones[0], daily.milestones[2]],
        weeklyActivity: miningAction === 'claim' ? 45 : 20, weeklyActivityMax: 60, weeklyCheckinCount: 3, weeklyMiningCount: 9, weeklyExchangeCount: 0,
        stipendThreshold: 40, stipendPreviewAmount: 0, stipendBaseAmount: 100, stipendGuildLevel: 1,
        stipendLevelMultiplier: 1, stipendActivityMultiplier: 0,
        weeklyTasks: ['checkin', 'mining', 'exchange'].map(key => ({
          key, label: key, progress: 0, target: 10, unit: '', activityReward: 20, bonusText: '奖励', completed: false
        }))
      },
      lines: ['本周活跃度', '【已领取】 10点：贡献点 ×2', '【未达标】 50点：宗门灵石 ×20、贡献点 ×5、宗门声望 ×1'],
      actions: miningAction === 'claim' ? ['/一键领取宗门周活奖励', '/一键日常'] : miningAction === 'start' ? ['/宗门采矿'] : miningAction === 'collect' ? ['/一键日常'] : [],
      absent: ['/宗门采矿', '/一键日常'].filter(c => c === '/宗门采矿' ? miningAction !== 'start' : miningAction !== 'collect' && miningAction !== 'claim')
    })),
    { cmd: '/宗门周常', data: {}, lines: ['加载失败'], actions: ['/宗门周常'] },
    {
      cmd: single,
      data: {
        outcome: 'result',
        message: '领取成功',
        receipt: {
          message: '领取成功',
          type: 'daily_activity',
          milestoneId: 2,
          currentPoints: 45,
          threshold: 40,
          rewards: { spiritStone: 100, contribution: 0, prestige: 0 }
        }
      },
      lines: ['领取成功', '奖励 #2', '当前45点'],
      actions: ['/宗门日常']
    },
    { cmd: single, reply: refusal('奖励已领取'), lines: ['状态：已领取'], actions: ['/宗门日常'] },
    { cmd: all, reply: refusal('当前没有可领取的宗门日活奖励。'), lines: ['暂无可领取奖励'], actions: ['/宗门日常'] },
    { cmd: all, data: { claimed: [], message: '成功', partial: false }, lines: ['结果待核对'], actions: ['/宗门日常'] },
    { cmd: stipend, reply: refusal('本周俸禄已领取'), lines: ['状态：已领取'], actions: ['/宗门周常'] },
    { cmd: stipend, reply: refusal('游戏服务暂时不可用，请稍后重试。'), lines: ['结果待核对'], actions: ['/宗门周常'] },
    { cmd: single, data: {}, lines: ['结果待核对'], actions: ['/宗门日常'] },
    { cmd: single, reply: refusal('尚未加入宗门'), lines: ['尚未加入宗门'], absent: ['/宗门日常'] }
  ];
  for (const item of cases)
    for (const priv of [true, false]) {
      data = item.data;
      reply = item.reply;
      const event = { text: item.cmd, platform: 'qq-bot' as const };
      const output = await app.dispatch(priv ? app.events.privateMessage(event) : app.events.groupMessage(event));
      assert.deepEqual(output.errors, []);
      assert.equal(output.messages.length, 1, item.cmd);
      const msg = output.messages[0];
      assert.equal(output.actions[msg.actionIndex].results?.[0].code, ResultCode.Ok);
      const v = inspectMessage(msg.nodes);
      for (const line of item.lines) assert.ok(v.text.includes(line), v.text);
      for (const action of item.actions ?? []) assert.equal(v.commands.filter(c => c === action).length, 1, action + v.text);
      for (const action of item.absent ?? []) assert.ok(!v.commands.includes(action), v.text);
      assert.ok(v.commands.includes('/我的宗门'));
      assert.deepEqual(v.commands.slice(-5), globalNavigationCommands);
      if ([single, all, stipend].includes(item.cmd)) assert.ok(!v.commands.some(cmd => cmd.includes('领取')), v.text);
    }
  assert.equal(requests.length, cases.length * 2);
});
