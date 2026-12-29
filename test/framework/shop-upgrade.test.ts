import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { createShopListHandler, shopBuyHandler } from '../../src/response/shop/handler';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });

const artifact = {
  shopCode: 'TOWER_SCORE', productId: 573, name: '灵蛇链·凡物', category: 'soul_artifact', itemId: 15,
  priceAmount: 200, priceCurrencyCode: 'TOWER_SCORE', priceCurrencyName: '积分', quantity: 1,
  secondaryPriceAmount: null, secondaryPriceCurrencyCode: null, secondaryPriceCurrencyName: null,
  grantCurrencyCode: null, grantCurrencyName: null, discountPriceAmount: null, discountRate: null, discountLabel: null,
  nextPurchaseAt: null, itemType: null, itemSubtype: null, typeLabel: '本命', requiredRealmId: null,
  requiredRealmName: null, requiredStars: null, lockReason: null, unlocked: true,
  limit: 3, used: 0, remaining: 3, limitPeriod: 'weekly', limitPeriodName: '每周'
};
const catalog = (products: object[], access: Record<string, unknown> = {}) => ({
  access: { hasCompanion: false, isFoundationRealm: true, canUseReputationShop: true, visibleShopCodes: ['WANBAOLOU', 'CHECKIN', 'TOWER_SCORE'], deniedReason: null, ...access },
  currencies: { spiritStone: 0, spiritsCrystal: 1000, spiritsMilk: 0, signInCoin: 100, towerScore: 1000, reputation: 0, tongxin: 0, greenBottle: 0 },
  page: 1, totalPages: 1, total: products.length, products
});

for (const isPrivate of [false, true]) {
  test(`商店真实处理器显示周额度、品级与售罄状态 ${isPrivate}`, async t => {
    const { app } = await gameFixture(t, r => businessEnvelope(r.bid, catalog([
      artifact, { ...artifact, productId: 575, name: '疾光羽·凡物', itemId: 16, used: 3, remaining: 0 }
    ])));
    const result = await app.runHandler(createShopListHandler(), isPrivate ? app.events.privateMessage({ text: '/商店 积分', platform: 'qq-bot' }) : app.events.groupMessage({ text: '/商店 积分', platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    for (const text of ['灵蛇链·凡物', '每周限3份', '剩余3份', '本周已兑完', '每周一00:00重置']) assert.ok(message.text.includes(text), message.text);
    assert.ok(message.commands.includes('/购买 573'));
    assert.ok(!message.commands.includes('/购买 575'));
    assert.ok(message.commands.includes('/图鉴详情 本命 16'));
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    for (const command of message.commands) assert.ok([...command].length <= 80, command);
  });
}

test('商店显示实际折后价及签到同款入口', async t => {
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, catalog([
    { ...artifact, productId: 2, shopCode: 'WANBAOLOU', name: '精力丹', category: 'item', itemId: 38, typeLabel: '丹药', priceAmount: 80, priceCurrencyName: '灵晶', priceCurrencyCode: 'SPIRIT_CRYSTAL', discountPriceAmount: 74, discountRate: 0.93, discountLabel: '9.3折' }
  ])));
  const result = await app.runHandler(createShopListHandler(), app.events.privateMessage({ text: '/商店 万宝楼', platform: 'qq-bot' }));
  assert.ok(result.messages[0].text.includes('74 灵晶（原价80，9.3折）'));
  assert.ok(result.messages[0].commands.includes('/商店 签到 搜索 精力丹'));
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
});

test('签到月额度售罄不生成购买按钮', async t => {
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, catalog([
    { ...artifact, productId: 574, shopCode: 'CHECKIN', priceAmount: 40, priceCurrencyName: '签到币', priceCurrencyCode: 'CHECKIN_COIN', limit: 1, used: 1, remaining: 0, limitPeriod: 'monthly', limitPeriodName: '每月' }
  ])));
  const result = await app.runHandler(createShopListHandler(), app.events.privateMessage({ text: '/商店 签到', platform: 'qq-bot' }));
  assert.ok(result.messages[0].text.includes('本月已兑完'));
  assert.ok(result.messages[0].text.includes('每月1日00:00重置'));
  assert.ok(!result.messages[0].commands.includes('/购买 574'));
});

// 劫车禁购：先把原因和恢复时刻说清楚，再隐藏万宝楼的购买按钮，其他商店照常
for (const isPrivate of [false, true]) {
  test(`万宝楼劫车禁购时置顶提示并隐藏购买按钮 ${isPrivate}`, async t => {
    const { app } = await gameFixture(t, r => businessEnvelope(r.bid, catalog([
      { ...artifact, productId: 2, shopCode: 'WANBAOLOU', name: '精力丹', category: 'item', itemId: 38, typeLabel: '丹药', priceAmount: 80, priceCurrencyCode: 'SPIRIT_CRYSTAL', priceCurrencyName: '灵晶', unlocked: false, lockReason: '昨日劫车禁购，11-20 00:00 恢复' },
      { ...artifact, productId: 3, shopCode: 'CHECKIN', name: '补签令', priceAmount: 40, priceCurrencyName: '签到币', priceCurrencyCode: 'CHECKIN_COIN' }
    ], { shopRaidBan: true, shopRaidBanUntil: '2026-11-20 00:00' })));
    const event = isPrivate ? app.events.privateMessage({ text: '/商店 万宝楼', platform: 'qq-bot' }) : app.events.groupMessage({ text: '/商店 万宝楼', platform: 'qq-bot' });
    const result = await app.runHandler(createShopListHandler(), event);
    const message = result.messages[0];
    assert.ok(message.text.includes('昨日参与劫车，2026-11-20 00:00 前无法在万宝楼购买。'), message.text);
    assert.ok(message.text.includes('精力丹'), message.text);
    assert.ok(message.text.includes('昨日劫车禁购，11-20 00:00 恢复'), message.text);
    assert.ok(!message.commands.includes('/购买 2'), message.commands.join(' '));
    assert.ok(message.commands.includes('/购买 3'), message.commands.join(' '));
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  });
}

test('未被禁购的万宝楼保留购买按钮且不显示提示', async t => {
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, catalog([
    { ...artifact, productId: 2, shopCode: 'WANBAOLOU', name: '精力丹', category: 'item', itemId: 38, typeLabel: '丹药' }
  ], { shopRaidBan: false, shopRaidBanUntil: null })));
  const result = await app.runHandler(createShopListHandler(), app.events.privateMessage({ text: '/商店 万宝楼', platform: 'qq-bot' }));
  assert.ok(result.messages[0].commands.includes('/购买 2'));
  assert.ok(!result.messages[0].text.includes('无法在万宝楼购买'));
});

for (const confirmedPreview of [false, true]) {
  test(`购买同款提示保留原付款，不自动改币种 ${confirmedPreview}`, async t => {
    const preview = { productId: 2, shopCode: 'WANBAOLOU', name: '精力丹', paid: '80 SPIRIT_CRYSTAL', granted: 1, buyCount: 1, needsConfirmation: confirmedPreview };
    const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, {
      preview, result: confirmedPreview ? null : { name: '精力丹', paid: preview.paid, granted: 1, buyCount: 1 },
      checkinAlternative: { ...preview, productId: 302, shopCode: 'CHECKIN', paid: '16 CHECKIN_COIN', granted: 2, needsConfirmation: false }
    }));
    const result = await app.runHandler(shopBuyHandler, app.events.privateMessage({ text: '/购买 2', platform: 'qq-bot' }));
    assert.equal(requests.length, 1);
    const message = result.messages[0];
    assert.ok(message.text.includes('80 灵晶'), message.text);
    assert.ok(message.text.includes('16 签到币'), message.text);
    assert.ok(message.commands.includes('/商店 签到'));
    if (confirmedPreview) {
      assert.ok(message.commands.includes('/购买 2 确认'));
      assert.ok(message.commands.includes('/商店 万宝楼'));
    } else assert.ok(message.text.includes('下次补给也可选择'));
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  });
}

test('商店购买显示服务端折后单价与总价，异常回执可核对', async t => {
  const reference = 'r1_1_s_1_' + 'a'.repeat(24);
  const preview = { productId: 2, shopCode: 'WANBAOLOU', name: '精力丹', paid: '191 SPIRIT_CRYSTAL', granted: 2, buyCount: 2, needsConfirmation: true,
    display: { unitPrice: '95 SPIRIT_CRYSTAL', balance: '300 SPIRIT_CRYSTAL', limit: '每日限3份，购买前剩余2份' } };
  let reason = '';
  const { app, requests } = await gameFixture(t, r => reason
    ? businessEnvelope(r.bid, undefined, [{ title: '商店', heading: 'WANBAOLOU', text: reason, buttons: [], advice: [] }])
    : businessEnvelope(r.bid, { preview, reference, result: null }));
  const run = async () => (await app.runHandler(shopBuyHandler, app.events.privateMessage({ text: '/购买 2 2', platform: 'qq-bot' }))).messages[0];
  const page = await run();
  for (const part of ['精力丹 #2','购买数量：2 份','折后单价：95 灵晶','合计：191 灵晶','余额：300 灵晶','购买前剩余2份']) assert.ok(page.text.includes(part), page.text);
  assert.ok(page.commands.includes('/购买 确认 ' + reference) && page.commands.includes('/商店 万宝楼'));
  for (const [message, status] of [['余额不足：灵晶需191，现有100，还差91','余额不足'],['已售罄','已售罄'],['需达到境界 ID5','未解锁'],['购买失败','结果待核对']]) {
    reason = message;
    const receipt = await run();
    assert.ok(receipt.text.includes('状态：' + status));
    assert.ok(receipt.commands.includes('/商店 万宝楼'));
    assert.ok(!receipt.commands.some(c => c.startsWith('/购买')));
    assert.deepEqual(receipt.commands.slice(-5), ['/我','/属性面板','/查看主线','/我的活动','/商店']);
  }
  assert.equal(requests.length, 5);
});
