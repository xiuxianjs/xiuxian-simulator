import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import visit from '../../src/response/shop/playerShop/visit/res';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => {
  mock.timers.reset();
  await shutdownLogger();
});

test('逛店使用精简响应并保留余额、按钮和翻页', async t => {
  const currencies = { spiritStone: 1, spiritsCrystal: 2, spiritsMilk: 3, signInCoin: 4, towerScore: 5, reputation: 6, tongxin: 7, greenBottle: 8 };
  const shop = { userId: 2, ownerName: '店主', shopName: '小铺', description: '欢迎', heatScore: 12, totalSales: 4, levelName: '良品商号' };
  const item = { listingId: 42, itemCategoryLabel: '装备', itemName: '玄铁剑', quantity: 1, unitPriceAmount: 7, currencyName: '灵晶', canPurchase: true };
  const pagination = { currentPage: 2, totalPages: 3 };
  const full = {
    currencies,
    shop: { ...shop, shopId: 3, totalVolume: 70, level: 2, status: 1, activeListings: 11 },
    items: [{ ...item, sellerUserId: 2, attributes: { detail: '原始属性' }, attributeView: { hidden: false, attrText: '攻击 +7' } }],
    pagination: { ...pagination, total: 11 }
  };
  const bubble = { currencies, shop, items: [{ ...item, attributeText: '攻击 +7' }], pagination };
  let data: unknown = full;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
  const render = async (payload: unknown) => {
    data = payload;
    const result = await app.runHandler(visit, app.events.privateMessage({ text: '/逛店 2 2', platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    return message.nodes;
  };
  const original = await render(full);
  const compact = await render(bubble);
  assert.deepEqual(original, compact);
  assert.match(inspectMessage(compact).text, /攻击 \+7/);
  assert.ok(inspectMessage(compact).commands.includes('/选购 42'));
  assert.ok(inspectMessage(compact).commands.includes('/逛店 2 3'));
  assert.ok(requests.every(req => (req.body.arguments as Record<string, unknown>).projection === 'bubble'));
});
