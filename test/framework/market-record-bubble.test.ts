import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import records from '../../src/response/market/records/res';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => {
  mock.timers.reset();
  await shutdownLogger();
});

test('交易记录完整和精简响应保留匿名、金额与翻页', async t => {
  const item = {
    listingId: 42, itemCategoryLabel: '材料', itemName: '玄铁', currencyName: '灵晶',
    displayQuantity: 2, displayUnitPrice: 5, displayTotalPrice: 10,
    createdAt: '2026-10-21T09:00:00+08:00'
  };
  const native = {
    id: 7, sellerUserId: 2, sellerName: '卖家修士', sellerExists: true, itemCategory: 'item',
    quantity: 2, unitPriceAmount: 5, totalPriceAmount: 10, currencyCode: 'SPIRIT_CRYSTAL',
    feeAmount: 1, sellerReceivedAmount: 9, feeRate: '0.10', displayFee: 1, displaySellerReceive: 9
  };
  const paging = { total: 12, currentPage: 2, totalPages: 3 };
  const full = {
    ...paging, mode: 'all', pageSize: 5,
    items: [
      { ...item, ...native, role: 'buy' },
      { ...item, ...native, role: 'sell', id: 8, listingId: 43 },
      { ...item, ...native, role: 'buy', id: 9, listingId: 44, sellerExists: false, sellerUserId: 999, sellerName: '' }
    ]
  };
  const bubble = {
    ...paging,
    items: [
      { ...item, role: 'buy', counterpartyName: '卖家修士' },
      { ...item, role: 'sell', listingId: 43, counterpartyName: '匿名', displayFee: 1, displaySellerReceive: 9 },
      { ...item, role: 'buy', listingId: 44, counterpartyName: '999' }
    ]
  };
  let data: unknown = full;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
  for (const isPrivate of [true, false]) {
    const render = async (payload: unknown) => {
      data = payload;
      const input = { text: '/我的交易记录 2', platform: 'qq-bot' };
      const event = isPrivate ? app.events.privateMessage(input) : app.events.groupMessage(input);
      const result = await app.runHandler(records, event);
      assert.equal(result.messages.length, 1);
      const message = result.messages[0];
      assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);

      return message.nodes;
    };
    const original = await render(full);
    const compact = await render(bubble);
    assert.deepEqual(compact, original);
    const view = inspectMessage(compact);
    assert.match(view.text, /卖家：卖家修士/);
    assert.match(view.text, /买家：匿名/);
    assert.match(view.text, /卖家：999/);
    assert.match(view.text, /手续费：1 灵晶\s+实得：9 灵晶/);
    assert.ok(view.commands.includes('/我的交易记录 3'));
  }
  assert.ok(requests.every(req => (req.body.arguments as Record<string, unknown>).projection === 'bubble'));
});

test('交易记录筛选、翻页、匿名与失败重试沿用原指令', async t => {
  const row = {
    role: 'sell', listingId: 42, counterpartyName: '隐藏买家', itemCategoryLabel: '材料', itemName: '玄铁',
    currencyName: '灵晶', displayQuantity: 2, displayUnitPrice: 20, displayTotalPrice: 40, displayFee: 2,
    displaySellerReceive: 38, createdAt: '2026-12-28T10:00:00+08:00'
  };
  let data: unknown = { items: [row], total: 8, currentPage: 2, totalPages: 2 };
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  const run = async (text: string) => inspectMessage((await app.runHandler(records, app.events.privateMessage({ text, platform: 'qq-bot' }))).messages[0].nodes);
  const page = await run('/我的记录 卖 2');
  assert.deepEqual(requests[0].body.arguments, { mode: 'sell', page: '2', projection: 'bubble' });
  assert.match(page.text, /买家：匿名/);
  assert.doesNotMatch(page.text, /隐藏买家/);
  assert.ok(page.commands.includes('/我的交易记录 卖 1'));
  assert.ok(page.commands.includes('/我的交易记录 买'));
  assert.deepEqual(page.commands.slice(-5), ['/我','/属性面板','/查看主线','/我的活动','/商店']);
  data = { items: [], total: 0, currentPage: 1, totalPages: 0 };
  assert.match((await run('/我的交易记录 买')).text, /暂无买入记录/);
  data = { items: [], total: 8, currentPage: 99, totalPages: 2 };
  assert.ok((await run('/我的交易记录 卖 99')).commands.includes('/我的交易记录 卖 2'));
  data = {};
  const failure = await run('/我的交易记录 买 2');
  assert.match(failure.text, /加载失败/);
  assert.ok(failure.commands.includes('/我的交易记录 买 2') && failure.commands.includes('/珍宝楼'));
});
