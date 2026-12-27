import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRobotMarketSell } from '../src/api/bot/market-sell-query';

test('半月灵晶装备与普通装备同页展示，并能继续查看报价', () => {
  // 服务端 TestMarketActivityQuoteAndCommit 的装备报价
  const range = {
    source: 'half_month', templateItemId: 41, minPrice: 19200, referencePrice: 192000, maxPrice: 384000,
    maxListingQuantity: 1, fixedQuantity: true, credibilityReady: true
  };
  const item = {
    userItemId: 9, templateId: 41, category: 'equipment', name: '活动装备', grade: '天', realm: '化神',
    quantity: 1, currentLowestPrice: null, priceRange: range
  };
  const list = (priceRange: unknown) => parseRobotMarketSell({
    mode: 'list', currentPage: 1, pageSize: 10, totalPages: 1, total: 2,
    items: [
      { ...item, userItemId: 8, templateId: 40, name: '普通装备', priceRange: { ...range, templateItemId: 40, source: 'median' } },
      { ...item, priceRange }
    ]
  }, 'list', 'equipment');
  const result = list(range);
  assert.ok(result.mode === 'list');
  assert.equal(result.page.items.length, 2);
  assert.deepEqual(result.page.items[1].priceRange, { min: 19200, ref: 192000, max: 384000 });
  const quote = parseRobotMarketSell({ mode: 'start', range }, 'start', 'equipment');
  assert.ok(quote.mode === 'start');
  assert.deepEqual(quote.range, range);
  assert.throws(() => list({ ...range, source: 'unknown' }), /价格区间不完整/);
  assert.throws(() => list({ ...range, suggestedPrice: 384001 }), /价格区间不完整/);
});
