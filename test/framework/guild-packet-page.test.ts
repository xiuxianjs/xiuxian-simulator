import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { parseClaimPacketPage, parseSentPacketPage } from '../../src/api/bot/guild-packet-page';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(shutdownLogger);

test('红包列表和已发红包兼容完整响应，当前页、超页和空列表气泡一致', async t => {
  let data: unknown;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const mine of [false, true]) {
    const command = mine ? '/我发的红包' : '/宗门红包';
    const entries = Array.from({ length: 7 }, (_, i) => {
      const base = { id: i + 1, currencyName: '灵石', perAmount: 100 };
      const action = i % 2 === 0;

      return mine
        ? { ...base, packetCount: 5, claimedCount: 2, statusText: action ? '已过期' : '已回收', canRecycle: action, recycleAmount: action ? 300 : undefined }
        : { ...base, remaining: 3, remainingAmount: 300, remainingTimeText: '1小时', senderId: 2, senderName: '青竹', claimStatus: action ? '可领取' : '已领取', canClaim: action };
    });
    for (const [total, page] of [[7, 1], [7, 2], [7, 99], [0, 1]]) {
      const full = {
        hasGuild: true,
        guildName: '青云',
        packets: entries.slice(0, total).map(item => ({
          packetCount: 5, claimedCount: 2, status: 3, recycled: 0, currencyType: 'spirit_stone',
          expiresAt: '2026-12-31T10:00:00Z', ...item, recycleAmount: 'recycleAmount' in item ? item.recycleAmount ?? 0 : 0
        }))
      };
      const compact = { guildName: '青云', total, page, items: entries.slice(0, total).slice((page - 1) * 5, page * 5) };
      for (const group of [false, true]) {
        const views: { text: string; commands: string[] }[] = [];
        for (data of [full, compact]) {
          const input = { text: command + ' ' + page, platform: 'qq-bot' };
          const result = await app.dispatch(group ? app.events.groupMessage(input) : app.events.privateMessage(input));
          assert.deepEqual(result.errors, []);
          assert.equal(result.messages.length, 1);
          const msg = result.messages[0];
          assert.equal(result.actions[msg.actionIndex].results?.[0].code, ResultCode.Ok);
          const request = requests.at(-1)!;
          assert.equal(request.listPage, 'v1/' + page);
          assert.deepEqual(request.body.arguments, {});
          const view = inspectMessage(msg.nodes);
          if (!total) assert.ok(view.text.includes(mine ? '你还没有发过红包' : '没有可领红包'), view.text);
          else if (page === 99) assert.ok(view.text.includes('页码超出范围') && view.commands.includes(command + ' 2'), view.text);
          else {
            const prefix = mine ? '/回收红包 ' : '/领红包 ';
            assert.deepEqual(view.commands.filter(c => c.startsWith(prefix)), (page === 1 ? [1, 3, 5] : [7]).map(id => prefix + id));
          }
          views.push({ text: view.text, commands: view.commands });
        }
        assert.deepEqual(views[0], views[1]);
      }
    }
  }
  assert.equal(requests.length, 32);
});

test('拒绝不完整的红包页和错误页码', () => {
  const page = { guildName: null, total: 1, page: 1, items: [] };
  for (const parse of [parseClaimPacketPage, parseSentPacketPage]) {
    assert.throws(() => parse(page, 1));
    assert.throws(() => parse(page, 2));
    assert.throws(() => parse({ ...page, items: [{ id: 1, perAmount: 100, currencyName: '灵石' }] }, 1));
  }
});
