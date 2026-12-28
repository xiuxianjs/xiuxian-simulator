import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import halfMonth from '../../src/response/halfMonthActivity/res';
import { gameFixture } from './fixture';

after(() => shutdownLogger());

test('半月活动保留历史礼盒数量、任务天数、跨币种商品编号和优惠按钮', async t => {
  const common = {
    month: '2026-11', day: 4, startsAt: '2026-11-14T16:00:00Z', endsAt: '2026-11-21T16:00:00Z',
    springSale: true, jade: 5, makeupPrice: 2
  };
  const tasks = Array.from({ length: 4 }, (_, i) => ({ name: `任务${i + 1}`, action: 'forge_craft', tiers: [{ count: 2, jade: 1 }] }));
  const task = tasks[3];
  const reward = { name: '灵草', quantity: 2, category: 'item', itemId: 71 };
  const offer = { original: 8, note: '活动优惠', shared: true };
  const products = Array.from({ length: 5 }, (_, i) => ({ id: `p${i + 1}`, currency: i ? 'SPIRIT_CRYSTAL' : 'JADE', price: 4, limit: 3, reward, offer }));
  const full = {
    ...common, products, tasks, task, unopened: ['2026-10', '2026-08'],
    progress: { signs: [{}, null, null, null, null, null, null], bought: { p5: 2 }, taskCounts: [0, 0, 0, 1], taskJade: [0, 0, 0, 0] }
  };
  const pages: Record<string, unknown> = {
    'v1/home': { ...common, task, todayCount: 1, todayJade: 0, signs: full.progress.signs.map(Boolean), unopened: ['2026-10'], unopenedCount: 2 },
    'v1/tasks/99': { total: 4, tasks: [{ ...task, day: 4, count: 1, jade: 0 }] },
    'v1/shop/2/SPIRIT_CRYSTAL': { endsAt: common.endsAt, springSale: true, total: 4, products: [{ number: 5, remaining: 1, price: 4, limit: 3, reward, offer }] },
    'v1/buy/5': { month: common.month, productId: 'p5' },
    'v1/buy/99': { month: common.month }
  };
  let legacy = true;
  const { app, requests } = await gameFixture(t, request => {
    if (request.path === '/api/v1/robot/identity') {
      return { bid: request.bid, account: { status: 'registered', playerId: 1 } };
    }
    if (request.path.endsWith('/preview')) {
      assert.equal(request.body.productId, 'p5');
      return { ref: `r1_a_hm_a_${'f'.repeat(24)}`, price: 4, currency: 'SPIRIT_CRYSTAL', reward, expiresAt: common.endsAt };
    }
    return legacy ? full : pages[request.halfMonthView ?? ''];
  });
  const send = async (text: string) => {
    const result = await app.runHandler(halfMonth, app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    return result.messages[0];
  };
  for (const [text, expected] of [
    ['/半月活动', /2 个待开启/],
    ['/半月活动 任务 99', /第 4 天/],
    ['/半月活动 商店 灵晶 2', /春节优惠剩余 1/],
    ['/半月活动 兑换 5', /确认兑换/],
    ['/半月活动 兑换 99', /选择漏签日或商品/]
  ] as const) {
    legacy = true;
    const before = await send(text);
    legacy = false;
    const after = await send(text);
    assert.deepEqual(after.nodes, before.nodes);
    assert.deepEqual(after.commands, before.commands);
    assert.match(after.text, expected);
    if (text.includes('商店')) {
      assert.ok(after.commands.includes('/半月活动 兑换 5'));
    }
  }
  assert.equal(requests.filter(r => r.path.endsWith('/preview')).length, 2);
});
