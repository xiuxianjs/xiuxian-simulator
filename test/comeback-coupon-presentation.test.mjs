import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { shutdownLogger } from 'alemonjs';
after(async () => { await shutdownLogger(); });
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: ['src/response/recharge/genesis.ts'],
  bundle: true, write: false, platform: 'node', format: 'esm',
  plugins: [{ name: 'runtime', setup(b) {
    b.onResolve({ filter: /^alemonjs$/ }, () => ({ path: import.meta.resolve('alemonjs'), external: true }));
  } }]
});
const { genesisBubble, parseGenesis } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const ref = 'r1_123_gx_123_0123456789abcdef01234567';
const offer = { Package: 5, Original: 64800, Eight: 3, Six: 1, EightDue: 51840, SixDue: 38880, Expiry: '12-25 09:00', Selected: 0 };
const quote = { Name: '道晶套餐', Due: 64800, Balance: 0, Cap: 600000, Held: 0, Yuan: 0, Tiers: null, Offer: offer };
function render(q, only = false, history = false) {
  const data = parseGenesis({ kind: 'genesis', quote: q, ref: only ? '' : ref });
  const flatten = nodes => nodes.flatMap(node => Array.isArray(node.value) ? flatten(node.value) : [node]);
  const nodes = flatten(genesisBubble('player', data, only, history).format.value);
  const commands = nodes.filter(n => ['MD.button', 'Button'].includes(n.type)).map(n => n.options.data);
  assert.ok(commands.every(c => [...c].length <= 80));
  return { text: nodes.map(n => n.value).join(''), commands };
}
test('normal checkout shows both prices and lets the player change or remove a coupon', () => {
  const before = render(quote);
  assert.ok(before.commands.includes('/充值购买 5 八折'));
  assert.ok(before.commands.includes('/充值购买 5 六折'));
  assert.match(before.text, /388.80/);
  assert.match(before.text, /518.40/);
  const after = render({ ...quote, Due: 38880, Offer: { ...offer, Selected: 60 } });
  assert.match(after.text, /应付 388.80/);
  assert.ok(after.commands.includes('/充值购买 5'));
  assert.ok(after.commands.includes('/创世结晶 现金 ' + ref));
  assert.ok(!after.commands.includes('/充值购买 5 六折'));
});
test('coupon list has no wallet funding buttons and expired offers cannot be selected', () => {
  const list = render({ ...quote, Due: 0, Tiers: [30], Offer: { ...offer, Package: 0 } }, true);
  assert.match(list.text, /八折充值券 ×3/);
  assert.match(list.text, /六折充值券 ×1/);
  assert.ok(!list.commands.some(c => c.startsWith('/充值 创世结晶')));
  assert.match(render({ ...quote, Due: 0, Offer: undefined }, true).text, /暂无可用回归券/);
});
test('wallet protections, expiry and coupon history are reflected by the real buttons', () => {
  const discounted = { ...offer, WalletDue: 45360, EightDue: 0, Seconds: 60 };
  const view = render({ ...quote, Due: 38880, Offer: { ...discounted, Selected: 60, Saved: 25920 } });
  assert.match(view.text, /60 秒/);
  assert.match(view.text, /优惠 ¥259\.20/);
  assert.ok(!view.commands.includes('/充值购买 5 八折'));
  assert.ok(!view.commands.includes('/我'));
  assert.ok(!view.commands.some(c => c.includes('结晶 结晶')));
  const one = render({ ...quote, Due: 0, Offer: { ...offer, Package: 0, Six: 0 } }, true);
  assert.doesNotMatch(one.text, /六折/);
  assert.ok(one.commands.includes('/我的优惠券 记录'));
  const history = render({ ...quote, Due: 0, Offer: undefined, History: [{ Rate: 60, State: '已使用', Date: '2026-12-18', Order: 'GOC001', Original: 64800, Paid: 38880 }] }, true, true);
  assert.match(history.text, /已使用/);
  assert.match(history.text, /388\.80/);
  assert.ok(history.commands.includes('/我的优惠券'));
});

test('新春券单列封顶和原价，已选择时仍可改用别的券', () => {
  const promotion = { ...offer, Spring: true, SpringDue: 61800 };
  const list = render({ ...quote, Due: 0, Offer: { ...promotion, Package: 0 } }, true);
  assert.match(list.text, /新春八折券 ×1 · 最多减 30 元/);
  assert.doesNotMatch(list.text, /抵扣不限额/);
  assert.ok(render({ ...quote, Offer: promotion }).commands.includes('/充值购买 5 新春八折'));
  const selected = render({ ...quote, Due: 61800, Offer: { ...promotion, Selected: 2027, Saved: 3000 } });
  assert.match(selected.text, /已选新春八折券 · 优惠 ¥30.00/);
  assert.match(selected.text, /应付 618.00/);
  assert.ok(selected.commands.includes('/充值购买 5 六折'));
});
