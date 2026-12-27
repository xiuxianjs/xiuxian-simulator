import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(shutdownLogger);
const packet = {
  id: 1,
  currencyType: 'spirit_stone',
  currencyName: '灵石',
  packetCount: 5,
  perAmount: 100,
  claimedCount: 2,
  expiresAt: '2026-12-31T10:00:00Z',
  remaining: 3,
  remainingTimeText: '1天',
  remainingAmount: 300,
  senderId: 2,
  senderName: '青竹',
  claimStatus: '已领取',
  canClaim: false
};
const page = { hasGuild: true, guildName: '青云', packets: [packet, { ...packet, id: 2, claimStatus: '可领取', canClaim: true }] };
const list = '/宗门红包';
const mine = '/我发的红包';
const claim = '/领红包 1';
const recycle = '/回收红包 1';
const failure = (text: string) => ({ title: '', heading: '', text, buttons: [], advice: [] });

test('红包状态与操作入口在群聊和私聊中保持一致', async t => {
  let data: unknown;
  let reply: ReturnType<typeof failure> | undefined;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data, reply ? [reply] : []));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    {
      cmd: list,
      data: page,
      lines: ['发放人：青竹 #2', '已领取', '可领取', '剩余金额：300灵石', '剩余份数：3/5', '到期：12-31 18:00'],
      actions: ['/领红包 2'],
      absent: [claim]
    },
    {
      cmd: list,
      data: { ...page, packets: [{ ...packet, claimStatus: undefined, canClaim: undefined, senderName: undefined, remainingAmount: undefined }] },
      lines: ['请核对领取状态'],
      actions: [claim]
    },
    {
      cmd: mine,
      data: { ...page, packets: [{ ...packet, status: 3, statusText: '已过期', recycled: 0, canRecycle: true, recycleAmount: 300 }] },
      lines: ['仅发放人', '可回收：300灵石'],
      actions: [recycle]
    },
    {
      cmd: mine,
      data: { ...page, packets: [{ ...packet, status: 4, statusText: '已回收', recycled: 1, canRecycle: false, recycleAmount: 0, remainingAmount: 0 }] },
      lines: ['已回收', '剩余金额：0灵石'],
      absent: [recycle]
    },
    { cmd: claim, reply: failure('红包已被领完'), lines: ['已领完'], absent: [claim] },
    { cmd: claim, reply: failure('红包已过期'), lines: ['已过期'], absent: [claim] },
    { cmd: claim, reply: failure('你已领取过此红包'), lines: ['已领取'], absent: [claim] },
    { cmd: recycle, reply: failure('没有执行该操作的权限'), lines: ['操作受限'], absent: [recycle] },
    { cmd: recycle, data: {}, lines: ['结果待核对'], actions: [mine], absent: [recycle] },
    { cmd: list, data: {}, lines: ['加载失败'], actions: [list] },
    { cmd: '/发红包 灵石 5 100', data: {}, lines: ['结果待核对'], actions: [mine], absent: ['/发红包 灵石 5 100'] }
  ];
  for (const item of cases)
    for (const priv of [false, true]) {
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
