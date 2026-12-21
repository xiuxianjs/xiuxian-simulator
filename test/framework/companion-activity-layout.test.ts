import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());
const reference = 'r1_19_cv_x4d2_1234567890abcdef12345678';
const confirm = '/双修 确认 ' + reference;
const back = { label: '返回道侣', command: '/我的道侣' };
const history = { label: '查看气血记录', command: '/双修 记录' };
const reply = (text: string, buttons = [back]) => ({ title: '道侣 · 双修', heading: '', text, buttons, advice: [] });
const panel = {
  ...reply('气血：240／1,680', [{ label: '各用 60 气血', command: confirm }, { label: '道侣用 120 气血', command: confirm.replace('19', '20') }, back]),
  blocks: [
    { text: '消耗：双方各 60 气血\n修为：你预计 +100，道侣预计 +150', quoted: true },
    { text: '你 · 消耗：0 气血（修为已达上限） · 修为：预计 +0\n道侣 · 消耗：120 气血 · 修为：预计 +300', quoted: true }
  ]
};
const receipt = reply('你 · 修为：+100 · 气血：180／1,680 · 消耗：60 气血\n青禾 · 修为：+0 · 气血：0／1,680 · 消耗：0 气血（气血待恢复）\n你 · 同心：+5', [
  history,
  back
]);
const replay = reply('状态：这笔已结算\n再次确认不会扣气血或增加修为。', [history, back]);
const daily = { partnerId: 12, partnerName: '青禾', dailyCheckIn: { accumulatedDays: 3, issued: [{ type: 'currency', name: '灵石', amount: 100 }] } };
const month = { partnerId: 12, partnerName: '青禾', monthCard: { days: 2, rewards: { spiritCrystal: 20, mentalPill: 2, qiPill: 2 } } };

test('双修档位与双方结算、代领归属、业务拒绝和待核对均保留底栏及返回入口', async t => {
  let data: unknown;
  let feedback: Record<string, unknown> | undefined;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data, feedback ? [feedback] : []));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    {
      command: '/双修',
      feedback: panel,
      texts: ['选择双修档位', '灵契达到共修', '双方各 60 气血', '道侣预计 +150', '修为已达上限', '120 气血'],
      actions: [confirm, confirm.replace('19', '20')]
    },
    { command: '/双修 60', data: receipt, texts: ['双修结算完成', '修为：+100', '青禾 · 修为：+0', '气血待恢复', '同心：+5'], actions: [history.command] },
    { command: confirm, data: replay, texts: ['这笔已结算', '不会扣气血或增加修为'], actions: [history.command] },
    { command: '/双修 记录', data: { ...reply('暂无气血记录。'), title: '气血 · 最近记录' }, texts: ['气血记录', '暂无气血记录'], actions: [] },
    { command: '/双修', feedback: reply('今日双修次数已达上限（1次/日）'), texts: ['已达次数上限'], actions: ['/道侣任务'] },
    { command: '/双修 60', feedback: reply('状态：你气血待恢复\n需要：60 气血\n现有：20 气血\n还差：40 气血'), texts: ['还差：40 气血'], actions: ['/双修'] },
    { command: '/双修', feedback: reply('双修于灵契达到共修后开启。'), texts: ['操作未完成', '灵契达到共修'], actions: [] },
    { command: confirm, data: {}, texts: ['结果待核对'], actions: [history.command] },
    { command: '/道侣签到', data: daily, texts: ['领取成功', '青禾（UID 12）', '累计签到：3 天', '灵石 ×100', '奖励已发放至道侣账户'], actions: ['/道侣月卡'] },
    {
      command: '/道侣月卡',
      data: month,
      texts: ['领取成功', '领取 2 天月卡奖励', '灵晶 ×20', '精力丹 ×2', '元力丹 ×2', '奖励已发放至道侣账户'],
      actions: ['/道侣签到']
    },
    {
      command: '/道侣签到',
      data: { ...daily, dailyCheckIn: { accumulatedDays: 3, issued: [] } },
      texts: ['领取成功', '本次无额外奖励'],
      actions: ['/道侣月卡']
    },
    { command: '/道侣签到', feedback: reply('今日已签到'), texts: ['道侣今日已签到'], actions: [] },
    { command: '/道侣月卡', feedback: reply('当前没有可领取的月卡奖励'), texts: ['暂无可领取月卡奖励'], actions: [] },
    { command: '/道侣月卡', feedback: reply('尚未开通月卡'), texts: ['操作未完成', '尚未开通月卡'], actions: [] },
    { command: '/道侣月卡', feedback: reply('月卡购买记录待核对，暂不可领取，请联系管理员'), texts: ['结果待核对'], actions: [] },
    { command: '/道侣签到', feedback: reply('你当前没有道侣'), texts: ['操作未完成', '你当前没有道侣'], actions: [] },
    { command: '/道侣签到', data: {}, texts: ['结果待核对'], actions: [] }
  ];
  for (const item of cases)
    for (const priv of [true, false]) {
      data = item.data;
      feedback = item.feedback;
      const result = await app.dispatch(
        priv ? app.events.privateMessage({ text: item.command, platform: 'qq-bot' }) : app.events.groupMessage({ text: item.command, platform: 'qq-bot' })
      );
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1, item.command);
      const view = inspectMessage(result.messages[0].nodes);
      for (const value of item.texts) assert.ok(view.text.includes(value), view.text);
      for (const action of item.actions) assert.ok(view.commands.includes(action), action);
      assert.ok(view.commands.includes('/我的道侣'));
      assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
      assert.ok(view.commands.every(command => [...command].length <= 80));
      if (item.feedback !== panel) assert.ok(!view.commands.some(command => command.startsWith('/双修 确认 ')), view.text);
      if (item.texts.includes('结果待核对')) assert.ok(!view.commands.some(command => ['/道侣签到', '/道侣月卡'].includes(command)));
    }
  assert.equal(requests.length, cases.length * 2);
});
