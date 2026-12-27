import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createResult, ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());
const giftOption = (name: string, itemId: number, isPremium = false) => ({ name, itemId, quantity: 3, intimacy: 15, isPremium });
const options = {
  mode: 'OPTIONS',
  targetId: 12,
  giftName: '',
  targets: null,
  mutation: null,
  options: {
    targetFound: true,
    targetId: 12,
    targetName: '青禾',
    gifts: [giftOption('同心结', 1), giftOption('素心绢帕', 2, true), giftOption('灵溪玉佩', 3), giftOption('三生缘', 4, true)],
    dailyPremiumGiftUsed: 2,
    dailyPremiumGiftLimit: 2,
    weeklyIntimacyUsed: 45,
    weeklyIntimacyLimit: 50
  }
};
const gift = {
  mode: 'GIFT',
  targetId: 12,
  giftName: '同心结',
  targets: null,
  options: null,
  mutation: {
    success: true,
    message: '礼物已送出，灵契值+5。',
    giftName: '同心结',
    targetName: '青禾',
    reply: '仙缘渐深。',
    intimacyGained: 5,
    tongxinGained: 10,
    premium: false
  }
};
const care = { ownerId: 12, water: 2, worm: 0, weed: 1, harvested: 0, message: '浇灌：2 项\n除草：1 项\n收获归道侣所有' };
const feedback = (text: string) => ({ title: '', heading: '', text, buttons: [], advice: [] });
test('道侣赠礼与照料真实路由展示对象、结算、异常及常驻五键', async t => {
  let data: unknown;
  let reason: ReturnType<typeof feedback> | undefined;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data, reason ? [reason] : []));
  app.actions.on('mention.get', () => [createResult(ResultCode.Ok, 'No mentions', [])]);
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    {
      cmd: '/赠送 12',
      data: options,
      lines: ['青禾 #12', '选择要赠送的礼物', '持有：3 件', '消耗：1 件', '灵契：+15（受额度限制）', '本周灵契：45/50', '珍礼今日已送：2/2'],
      actions: ['/赠送 礼物 同心结 12', '/赠送 12 第2页']
    },
    { cmd: '/赠送 12 第2页', data: options, lines: ['三生缘'], actions: ['/赠送 礼物 三生缘 12'] },
    { cmd: '/赠送 礼物 同心结 12', data: gift, lines: ['青禾 #12', '赠送成功', '消耗：同心结 ×1', '灵契：+5', '你的同心值：+10'], actions: ['/赠礼记录 送出'] },
    { cmd: '/赠送 礼物 同心结 12', reason: feedback('「青禾」珍礼日赠两次为限，今日次数已尽'), lines: ['已达赠礼上限'], actions: [] },
    { cmd: '/赠送 礼物 同心结 12', reason: feedback('同心结数量不足'), lines: ['操作未完成', '同心结数量不足'], actions: ['/储物袋'] },
    { cmd: '/赠送 礼物 同心结 12', data: {}, lines: ['结果待核对'], actions: ['/赠礼记录 送出'] },
    {
      cmd: '/一键照料道侣灵田 12',
      data: care,
      lines: ['照料完成', '道侣 #12', '浇灌：2 项', '除草：1 项', '奖励归属'],
      actions: ['/查看灵田 12', '/一键照料道侣灵田 12 代收割']
    },
    {
      cmd: '/一键照料道侣灵田 12 代收割',
      data: { ...care, harvested: 1, message: '浇灌：2 项\n结果：收割 1 块灵田\n收获：凝气草 ×3\n经验：灵植经验 +5\n收获归道侣所有' },
      lines: ['照料完成', '成熟灵植代收割', '收获：凝气草 ×3', '收获归道侣所有'],
      actions: ['/查看灵田 12']
    },
    {
      cmd: '/一键照料道侣灵田 12',
      data: { ...care, water: 0, weed: 0, message: '灵田无须照料。\n收获归道侣所有' },
      lines: ['暂无需要照料的项目'],
      actions: ['/查看灵田 12', '/一键照料道侣灵田 12 代收割']
    },
    {
      cmd: '/一键照料道侣灵田 12',
      data: { ...care, message: '浇灌：2 项\n除虫：该灵植数据异常，暂时无法照料\n收获归道侣所有' },
      lines: ['部分完成', '浇灌：2 项', '该灵植数据异常'],
      actions: ['/查看灵田 12']
    },
    {
      cmd: '/一键照料道侣灵田 12',
      data: { ...care, message: '浇灌：2 项\n除虫：操作失败，请稍后重试\n收获归道侣所有' },
      lines: ['结果待核对', '浇灌：2 项'],
      actions: ['/查看灵田 12', '/灵田记录']
    },
    { cmd: '/一键照料道侣灵田 12', reason: feedback('当前没有道侣'), lines: ['操作未完成', '当前没有道侣'], actions: [] },
    { cmd: '/一键照料道侣灵田 12', reason: feedback('今日照料次数已达上限'), lines: ['已达次数上限'], actions: [] },
    { cmd: '/一键照料道侣灵田 12 代收割', data: {}, lines: ['结果待核对'], actions: ['/灵田记录'] },
    { cmd: '/一键照料道侣灵田 12', data: { message: '' }, lines: ['结果待核对'], actions: ['/灵田记录'] }
  ];
  for (const item of cases)
    for (const priv of [true, false]) {
      data = item.data;
      reason = item.reason;
      const event = priv ? app.events.privateMessage({ text: item.cmd, platform: 'qq-bot' }) : app.events.groupMessage({ text: item.cmd, platform: 'qq-bot' });
      const result = await app.dispatch(event);
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1, item.cmd);
      const output = result.messages[0];
      assert.equal(result.actions[output.actionIndex].results?.[0].code, ResultCode.Ok);
      const view = inspectMessage(output.nodes);
      for (const line of item.lines) assert.ok(view.text.includes(line), view.text);
      for (const action of item.actions) assert.ok(view.commands.includes(action), action);
      assert.ok(view.commands.includes('/我的道侣'));
      assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
      assert.ok(view.commands.every(cmd => [...cmd].length <= 80));
      if (item.cmd.startsWith('/一键照料') && !item.actions.includes('/一键照料道侣灵田 12 代收割'))
        assert.ok(!view.commands.includes('/一键照料道侣灵田 12 代收割'), view.text);
      if (item.lines.includes('结果待核对')) assert.ok(!view.commands.includes(item.cmd));
    }
  assert.equal(requests.length, cases.length * 2);
});
