import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());
const guide = {
  dailyWorshipDone: false,
  canWorship: true,
  introText: '选择供品',
  noticeText: '每日仅可祭祀1次',
  offers: [
    { name: '灵石', cost: 5000, activity: 5, contribution: 20, line: '灵石：消耗5000，增加5点活跃、20点贡献', canWorship: true },
    { name: '灵晶', cost: 200, activity: 10, contribution: 40, line: '灵晶：消耗200，增加10点活跃、40点贡献', canWorship: false }
  ]
};
const mining = '/宗门采矿';
const worship = '/祭祀祖师';
const mineral = '/祭祀祖师 灵石';
const checkin = '/宗门签到';
const failure = (text: string) => ({ title: '', heading: '', text, buttons: [], advice: [] });
test('宗门任务保留资格、结算状态和日常入口，群聊与私聊均只请求一次', async t => {
  let data: unknown;
  let reply: ReturnType<typeof failure> | undefined;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data, reply ? [reply] : []));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    { cmd: checkin, reply: failure('你今天已经签到过了'), lines: ['今日已完成'] },
    { cmd: checkin, reply: failure('今日签到次数已达上限'), lines: ['次数已达上限'] },
    { cmd: worship, data: { code: 'GUIDE', data: guide }, lines: ['今日可祭祀', '消耗5000', '增加5点活跃、20点贡献'], available: [mineral] },
    { cmd: worship, data: { code: 'GUIDE', data: { ...guide, dailyWorshipDone: true, canWorship: false } }, lines: ['今日已完成', '次数已达上限'] },
    { cmd: worship, data: {}, lines: ['加载失败'], available: [worship] },
    { cmd: mineral, reply: failure('今日已完成祭祀祖师'), lines: ['今日已完成'] },
    { cmd: mineral, data: {}, lines: ['结果待核对'] },
    { cmd: mining, reply: failure('游戏服务暂时不可用，请稍后重试。'), lines: ['结果待核对'] },
    {
      cmd: '/宗门挖矿',
      data: {
        message: '采矿进行中',
        receipt: {
          outcome: 'in_progress',
          message: '采矿进行中',
          guildId: 1,
          guildName: '青云',
          veinLevel: 3,
          miningQuota: 10,
          remainingSeconds: 1800,
          settledHours: 0,
          spiritStoneAdded: 0,
          contributionAdded: 0,
          dailyActivityAdded: 0,
          started: false,
          capReached: false
        }
      },
      lines: ['尚未到结算时间', '每满1小时', '最多累计6小时', '1800秒']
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
      assert.ok(view.commands.includes('/宗门日常'));
      assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
      assert.deepEqual(
        view.commands.filter(cmd => cmd.startsWith(worship) || cmd === mining || cmd === checkin),
        item.available ?? []
      );
    }
  assert.equal(requests.length, cases.length * 2);
});
