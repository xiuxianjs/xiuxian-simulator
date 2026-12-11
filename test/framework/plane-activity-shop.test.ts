import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage, type TestMessage } from 'alemonjs/testing';
import planeActivity from '../../src/response/planeActivity/res';
import { gameFixture, type BusinessRequest } from './fixture';

after(() => shutdownLogger());

type FixtureApp = Awaited<ReturnType<typeof gameFixture>>['app'];

const products = [
  { id: 'p1', currency: 'TIME_LEAF', price: 10, remaining: 5, limit: 14, item: { name: '气血丹', quantity: 2 } },
  { id: 'p2', currency: 'TIME_LEAF', price: 20, remaining: 1, limit: 1, item: { name: '洗髓丹', quantity: 1 } }
];
const overview = {
  period: 'plane-test',
  title: '时空活动',
  phase: 'active',
  startsAt: '2026-12-10T16:00:00Z',
  endsAt: '2026-12-24T16:00:00Z',
  redeemEnds: '2026-12-24T16:00:00Z',
  date: '2026-12-18',
  signed: true,
  attendance: 8,
  leaves: 100,
  daily: [{ name: '气血丹', quantity: 2 }],
  products,
  tasks: []
};
const productOf = (id: unknown) => products.find(product => product.id === id) ?? products[0];
/** 请求不带 quantity 时按旧服务端响应，缺 quantity/unitPrice/total 供回退断言。 */
const previewOf = (request: BusinessRequest) => {
  const product = productOf(request.body.product);
  const quantity = Number(request.body.quantity ?? 1);

  return request.body.quantity === undefined
    ? { ref: `ref-${product.id}-1`, product, balance: 100 }
    : { ref: `ref-${product.id}-${quantity}`, product, balance: 100, quantity, unitPrice: product.price, total: product.price * quantity };
};
const confirmOf = (request: BusinessRequest) => {
  const ref = String(request.body.ref);
  const quantity = Number(ref.slice(ref.lastIndexOf('-') + 1));
  const product = products.find(item => ref.startsWith(`ref-${item.id}-`)) ?? products[0];

  return {
    items: [{ name: product.item.name, amount: product.item.quantity * quantity }],
    leaves: 0,
    balance: 100 - product.price * quantity,
    paid: product.price * quantity,
    paymentCurrency: 'TIME_LEAF'
  };
};
const respond = (request: BusinessRequest) => {
  if (request.path === '/api/v1/robot/identity') {
    return { bid: request.bid, account: { status: 'registered', playerId: 1 } };
  }
  if (request.path === '/api/v1/players/1/plane-activity/preview') return previewOf(request);
  if (request.path === '/api/v1/players/1/plane-activity/confirm') return confirmOf(request);
  assert.equal(request.path, '/api/v1/players/1/plane-activity');

  return overview;
};
const run = async (app: FixtureApp, text: string): Promise<TestMessage> => {
  const result = await app.runHandler(planeActivity, app.events.privateMessage({ text, platform: 'qq-bot' }));

  assert.deepEqual(result.errors, []);
  assert.equal(result.messages.length, 1);

  return result.messages[0];
};
const assertCommandBudget = (message: TestMessage) => {
  for (const command of message.commands) {
    assert.ok([...command].length <= 80, `按钮指令超过 80 字符：${command}`);
  }
};

test('商店列表：可兑换商品给 1 份与批量按钮，remaining=1 只给 1 份', async t => {
  const { app } = await gameFixture(t, respond);
  const message = await run(app, '/时空活动 商店');
  const view = inspectMessage(message.nodes);

  assert.match(view.text, /数量：还可兑换 5 份/);
  assert.match(view.text, /数量：还可兑换 1 份/);
  assert.match(view.text, /兑换 5 份›/);
  assert.doesNotMatch(view.text, /兑换 1 份›/);
  assert.ok(message.commands.includes('/时空活动 兑换 p1'));
  assert.ok(message.commands.includes('/时空活动 兑换 p1 5'));
  assert.ok(message.commands.includes('/时空活动 兑换 p2'));
  assert.ok(!message.commands.includes('/时空活动 兑换 p2 1'));
  assertCommandBudget(message);
});

test('1 份兑换：旧服务端缺 quantity/unitPrice/total 时按 1 份与商品单价回退', async t => {
  const { app, requests } = await gameFixture(t, respond);
  const message = await run(app, '/时空活动 兑换 p1');
  const view = inspectMessage(message.nodes);
  const preview = requests.find(request => request.path.endsWith('/plane-activity/preview'));

  assert.deepEqual(preview?.body, { period: 'plane-test', product: 'p1' });
  assert.match(view.text, /物品：气血丹 ×2/);
  assert.match(view.text, /份数：1 份，兑换后剩 4 份/);
  assert.match(view.text, /单价：10 时空落叶/);
  assert.match(view.text, /合计：10 时空落叶/);
  assert.match(view.text, /余额：100 → 90/);
  assert.doesNotMatch(view.text, /NaN|undefined/);
  assert.ok(message.commands.includes('/时空活动 确认 ref-p1-1'));
  assert.ok(message.commands.includes('/时空活动 商店'));
  assertCommandBudget(message);
});

test('N 份兑换：指令带份数，预览显示合计与余额变化，确认按服务端 paid 与倍数奖励', async t => {
  const { app, requests } = await gameFixture(t, respond);
  const previewMessage = await run(app, '/时空活动 兑换 p1 3');
  const preview = requests.find(request => request.path.endsWith('/plane-activity/preview'));
  const view = inspectMessage(previewMessage.nodes);

  assert.deepEqual(preview?.body, { period: 'plane-test', product: 'p1', quantity: 3 });
  assert.match(view.text, /物品：气血丹 ×6/);
  assert.match(view.text, /份数：3 份，兑换后剩 2 份/);
  assert.match(view.text, /单价：10 时空落叶/);
  assert.match(view.text, /合计：30 时空落叶/);
  assert.match(view.text, /余额：100 → 70/);
  assert.ok(previewMessage.commands.includes('/时空活动 确认 ref-p1-3'));
  assertCommandBudget(previewMessage);

  const confirmMessage = await run(app, '/时空活动 确认 ref-p1-3');
  const confirmView = inspectMessage(confirmMessage.nodes);

  assert.match(confirmView.text, /费用：30 时空落叶/);
  assert.match(confirmView.text, /气血丹 ×6/);
  assert.doesNotMatch(confirmView.text, /NaN|undefined/);
  assertCommandBudget(confirmMessage);
});

test('份数非正整数给固定提示且不回显输入', async t => {
  const { app, requests } = await gameFixture(t, respond);

  for (const raw of ['0', '-1', '1.5', 'abc']) {
    const message = await run(app, `/时空活动 兑换 p1 ${raw}`);
    const view = inspectMessage(message.nodes);

    assert.match(view.text, /份数需为正整数/);
    assert.doesNotMatch(view.text, new RegExp(raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.ok(message.commands.includes('/时空活动 商店'));
    assertCommandBudget(message);
  }
  assert.ok(!requests.some(request => request.path.endsWith('/plane-activity/preview')));
});
