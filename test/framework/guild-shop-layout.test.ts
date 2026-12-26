import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(shutdownLogger);
const shop = '/宗门商店';
const exchange = '/宗门商店兑换 1';
const refresh = '/宗门商店 刷新';
const confirm = refresh + ' r1_1_j_1_' + 'a'.repeat(24);
const auto = '/宗门商店自动刷新';
const error = (text: string) => ({ title: '', heading: '', text, buttons: [], advice: [] });
const item = {
  id: 9,
  index: 1,
  itemId: 3,
  name: '药草',
  category: 'material',
  quantity: 2,
  priceContribution: 20,
  purchased: false,
  canExchange: true,
  statusText: '未兑换',
  itemType: null,
  itemSubtype: null
};
const page = {
  contributionPoints: 100,
  items: [item, { ...item, index: 2, id: 10, purchased: true, canExchange: false, statusText: '已兑换' }],
  autoRefreshEnabled: false,
  autoRefreshHours: [],
  autoRefreshStatusText: '未开启',
  refreshDailyLimit: 3,
  isLeader: false
};
test('宗门商店按服务端状态展示商品与刷新回执，失败时提供核对入口', async t => {
  let data: unknown;
  let reply: ReturnType<typeof error> | undefined;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data, reply ? [reply] : []));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    {
      cmd: shop,
      data: page,
      lines: ['贡献点：100', '每日刷新上限：3 次', '药草 ×2（未兑换）', '药草 ×2（已兑换）', '价格：20 贡献点'],
      actions: [exchange, refresh],
      absent: [auto, '/宗门商店兑换 2']
    },
    { cmd: shop, data: { ...page, items: [] }, lines: ['暂无商品'], absent: [exchange] },
    {
      cmd: exchange,
      data: { outcome: 'result', receipt: { itemId: 9, itemName: '药草', quantity: 2, contributionDelta: -10, prestigeGain: 0, remainingDailyCount: 0 } },
      lines: ['兑换成功', '商品编号：1', '贡献点净变化：-10', '声望获取次数已达上限'],
      absent: [exchange]
    },
    { cmd: exchange, reply: error('该商品已经兑换'), lines: ['状态：已兑换'], absent: [exchange] },
    { cmd: exchange, reply: error('贡献点不足'), lines: ['贡献点不足'], actions: ['/宗门日常'], absent: [exchange] },
    { cmd: refresh, reply: error('今日商店刷新次数已用尽'), lines: ['刷新次数已达上限'], absent: [refresh] },
    {
      cmd: confirm,
      data: { receipt: { guildId: 1, cost: 1000, remaining: 1, itemCount: 6 }, pageError: '商店页面暂不可用' },
      lines: ['刷新成功', '商品列表暂时无法加载', '今日剩余：1 次'],
      absent: [confirm, refresh]
    },
    { cmd: confirm, data: {}, lines: ['结果待核对'], absent: [confirm, refresh] },
    { cmd: exchange, data: {}, lines: ['结果待核对'], absent: [exchange] },
    { cmd: refresh, data: {}, lines: ['加载失败'], absent: [confirm] },
    { cmd: auto + ' 关闭', data: {}, lines: ['结果待核对'], actions: [auto], absent: [auto + ' 关闭'] },
    { cmd: auto, reply: error('没有执行该操作的权限'), lines: ['操作受限'], absent: [auto + ' 开启', auto + ' 关闭'] }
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
      for (const cmd of item.actions ?? []) assert.ok(view.commands.includes(cmd), view.text);
      for (const cmd of item.absent ?? []) assert.ok(!view.commands.includes(cmd), view.text);
      assert.ok(view.commands.includes(item.cmd === shop ? '/我的宗门' : shop));
      assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
    }
  assert.equal(requests.length, cases.length * 2);
});
