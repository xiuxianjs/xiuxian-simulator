import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import materials from '../../src/response/storage/newBag/materials/res';
import props from '../../src/response/storage/newBag/props/res';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => {
  mock.timers.reset();
  await shutdownLogger();
});

// 服务端契约：`quantity` 是可用数量，珍宝楼上架把数量移到 `listedQuantity`。
// 机器人只渲染 `quantity` 时，「全部上架」会显示成 数量：×0。
type Node = { type?: string; value?: unknown };

const item = (fields: Record<string, unknown>) => ({
  userItemId: 1,
  itemId: 1,
  name: '物品',
  type: 'prop',
  subtype: 'pill',
  quantity: 0,
  listedQuantity: 0,
  isLocked: 0,
  stackMax: 999,
  permission: 0,
  isStackable: true,
  grade: null,
  realm: null,
  effect: {},
  capabilities: [{ kind: 'viewDetail' }],
  ...fields
});

const page = (activeSubcategory: string, items: unknown[]) => ({
  activeSubcategory,
  pagination: { page: 1, pageSize: 5, total: items.length, totalPages: 1 },
  items,
  capabilities: [{ kind: 'viewProfile' }],
  playerStageLevel: 0
});

/** 逐节点取纯文本，供断言精确文案（不依赖 markdown 渲染的近似结果）。 */
function textNodes(nodes: unknown, out: string[] = []): string[] {
  if (Array.isArray(nodes)) {
    for (const node of nodes) textNodes(node, out);

    return out;
  }
  if (!nodes || typeof nodes !== 'object') {
    return out;
  }
  const node = nodes as Node;

  if (node.type === 'MD.text') {
    if (typeof node.value === 'string') {
      out.push(node.value);
    }

    return out;
  }
  textNodes(node.value, out);

  return out;
}

const factLines = (nodes: unknown) => textNodes(nodes).filter(line => line.startsWith('数量：'));

// 次品通灵丹 #25795：可用 0 / 上架中 1，珍宝楼全部上架的线上样本。
const listedPill = item({
  id: 25795,
  itemId: 25795,
  name: '次品通灵丹',
  quantity: 0,
  listedQuantity: 1,
  grade: { id: 1, name: '次品', realmId: 1 },
  realm: { id: 1, name: '炼气', level: 1 },
  capabilities: [{ kind: 'viewDetail' }, { kind: 'lock' }]
});
// 清灵丹 #24948：0/0 旧残留，改后由服务端清理，机器人侧文案必须与改前逐字一致。
const residuePill = item({
  id: 24948,
  itemId: 24948,
  name: '清灵丹',
  quantity: 0,
  listedQuantity: 0,
  grade: { id: 2, name: '凡品', realmId: 1 },
  realm: { id: 1, name: '炼气', level: 1 },
  capabilities: [{ kind: 'viewDetail' }]
});
const availablePill = (id: number, name: string, quantity: number, grade: string, realm: string, realmLevel: number) =>
  item({
    id,
    itemId: id,
    name,
    quantity,
    listedQuantity: 0,
    grade: { id: 3, name: grade, realmId: realmLevel },
    realm: { id: realmLevel, name: realm, level: realmLevel },
    capabilities: [{ kind: 'consume' }]
  });

const incidentPage = page('pill', [
  listedPill,
  residuePill,
  availablePill(19583, '明悟丹', 3, '中品', '筑基', 2),
  availablePill(16803, '元力丹', 79, '中品', '筑基', 2),
  availablePill(16774, '精力丹', 92, '上品', '结丹', 3)
]);

async function render(t: Parameters<typeof gameFixture>[0], handler: typeof props, text: string, data: unknown, isPrivate: boolean) {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
  const event = isPrivate
    ? app.events.privateMessage({ text, platform: 'qq-bot' })
    : app.events.groupMessage({ text, platform: 'qq-bot' });
  const result = await app.runHandler(handler, event);

  assert.equal(requests.length, 1);
  assert.equal(result.messages.length, 1);
  const message = result.messages[0];

  assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);

  return { requests, result, message, view: inspectMessage(message.nodes) };
}

for (const isPrivate of [false, true]) {
  test(`储物袋道具显示上架中数量 private=${isPrivate}`, async t => {
    const { requests, message, view } = await render(t, props, '/储物袋 道具 丹药', incidentPage, isPrivate);

    assert.ok(requests[0].path.endsWith('/storage.props'));
    assert.deepEqual(requests[0].body.arguments, { args: ['丹药'] });

    // 上架中的物品同时显示可用数量与上架数量，标签不得缺失。
    assert.deepEqual(factLines(message.nodes), [
      '数量：×0 · 上架中：×1 · 品级：次品 · 境界：炼气',
      '数量：×0 · 品级：凡品 · 境界：炼气',
      '数量：×3 · 品级：中品 · 境界：筑基',
      '数量：×79 · 品级：中品 · 境界：筑基',
      '数量：×92 · 品级：上品 · 境界：结丹'
    ]);
    assert.ok(view.text.includes('上架中：×1'));
    // 只有上架中的那一行带新标签，其余物品一行都不多。
    assert.equal(factLines(message.nodes).filter(line => line.includes('上架中')).length, 1);
    // 按钮与分页入口保持不变。
    assert.ok(view.commands.includes('/物品详情 次品通灵丹'));
    assert.ok(view.commands.includes('/服用 明悟丹 1'));
    assert.ok(view.commands.includes('/我'));
  });

  test(`储物袋道具未上架时文案与改前逐字一致 private=${isPrivate}`, async t => {
    const untouched = page('pill', [residuePill]);
    const { message, view } = await render(t, props, '/储物袋 道具 丹药', untouched, isPrivate);

    assert.deepEqual(factLines(message.nodes), ['数量：×0 · 品级：凡品 · 境界：炼气']);
    assert.doesNotMatch(JSON.stringify(message.nodes), /上架中/);
    assert.ok(!view.text.includes('上架中'));
    assert.ok(view.commands.includes('/物品详情 清灵丹'));
  });
}

const herb = (fields: Record<string, unknown>) => item({ type: 'material', subtype: 'herb', ...fields });
const listedHerbPage = page('herb', [
  herb({
    id: 1,
    itemId: 1,
    name: '灵草',
    quantity: 0,
    listedQuantity: 2,
    grade: { id: 2, name: '凡品', realmId: 1 },
    realm: { id: 1, name: '炼气', level: 1 }
  }),
  // 部分上架：可用与上架同时大于 0，顺序固定为 数量 → 上架中 → 品级 → 境界。
  herb({
    id: 2,
    itemId: 2,
    name: '药草',
    quantity: 4,
    listedQuantity: 6,
    grade: { id: 2, name: '凡品', realmId: 1 },
    realm: { id: 1, name: '炼气', level: 1 }
  })
]);
const untouchedHerbPage = page('herb', [
  herb({ id: 3, itemId: 3, name: '仙草', quantity: 12, listedQuantity: 0 })
]);

for (const isPrivate of [false, true]) {
  test(`储物袋材料显示上架中数量 private=${isPrivate}`, async t => {
    const { requests, message, view } = await render(t, materials, '/储物袋 材料 草药', listedHerbPage, isPrivate);

    assert.ok(requests[0].path.endsWith('/storage.materials'));
    assert.deepEqual(requests[0].body.arguments, { args: ['草药'] });
    assert.deepEqual(factLines(message.nodes), [
      '数量：×0 · 上架中：×2 · 品级：凡品 · 境界：炼气',
      '数量：×4 · 上架中：×6 · 品级：凡品 · 境界：炼气'
    ]);
    assert.ok(view.text.includes('上架中：×2'));
    assert.ok(view.commands.includes('/物品详情 灵草'));
  });

  test(`储物袋材料未上架时文案与改前逐字一致 private=${isPrivate}`, async t => {
    const { message, view } = await render(t, materials, '/储物袋 材料 草药', untouchedHerbPage, isPrivate);

    // 品级/境界为 null 时仍沿用原有「未知」兜底，且不出现新标签。
    assert.deepEqual(factLines(message.nodes), ['数量：×12 · 品级：未知 · 境界：未知']);
    assert.doesNotMatch(JSON.stringify(message.nodes), /上架中/);
    assert.ok(!view.text.includes('上架中'));
  });
}

test('新道具其他展示与批量锁定都使用同一分类，保留上一页命令', async t => {
  const sample = item({ id: 85, itemId: 85, name: '重列旗', subtype: 'other', quantity: 2 });
  const data = { ...page('bag-other', [sample]), pagination: { page: 2, pageSize: 5, total: 6, totalPages: 2 }, capabilities: [{ kind: 'lockAll' }, { kind: 'unlockAll' }, { kind: 'viewProfile' }] };
  const { requests, view } = await render(t, props, '/储物袋 道具 其他 2', data, false);

  assert.deepEqual(requests[0].body.arguments, { args: ['其他', '2'] });
  assert.ok(view.text.includes('▸其他'));
  assert.ok(view.text.includes('重列旗'));
  for (const command of ['/储物袋 道具 垂钓用品', '/储物袋 道具 洞府阵盘', '/储物袋 道具 其他 1', '/锁定 道具 其他', '/解锁 道具 其他', '/储物袋']) {
    assert.ok(view.commands.includes(command), command);
  }
  assert.ok(!view.commands.includes('/解锁 道具 其它'));
});

test('新材料标签与页内灵田分组由真实处理器发出', async t => {
  const data = page('bag-farm', [
    herb({ id: 232, itemId: 232, subtype: 'other', name: '聚灵草种', bagSection: '种子' }),
    herb({ id: 231, itemId: 231, subtype: 'other', name: '灵锄', bagSection: '开垦与升级' })
  ]);
  const { requests, message, view } = await render(t, materials, '/储物袋 材料 灵田材料', data, true);

  assert.deepEqual(requests[0].body.arguments, { args: ['灵田材料'] });
  assert.deepEqual(textNodes(message.nodes).filter(text => ['种子', '开垦与升级'].includes(text)), ['种子', '开垦与升级']);
  assert.ok(view.commands.includes('/储物袋 材料 境界突破'));
  assert.ok(view.commands.includes('/储物袋 材料 本命物材料'));
  assert.ok(!view.commands.includes('/储物袋 材料 经验材料'));
});

test('新阵盘库存显示锁定阵盘，激活按钮只使用服务端允许的模板编号', async t => {
  const data = page('bag-formation', [
    item({ id: 110, itemId: 244, name: '隐息阵盘', subtype: 'other', quantity: 1, isLocked: 1, capabilities: [{ kind: 'unlock' }] }),
    item({ id: 111, itemId: 245, name: '冻结阵盘', subtype: 'other', quantity: 1, capabilities: [{ kind: 'activateFormation' }] })
  ]);
  const { view } = await render(t, props, '/储物袋 道具 洞府阵盘', data, true);

  assert.ok(view.commands.includes('/解锁 道具 110'));
  assert.ok(view.commands.includes('/激活阵盘 245'));
  assert.ok(!view.commands.includes('/激活阵盘 244'));
});

test('旧服务端返回默认分类时，新分类不沿用该页的批量操作', async t => {
  const data = { ...incidentPage, capabilities: [{ kind: 'lockAll' }, { kind: 'unlockAll' }] };
  const { view } = await render(t, props, '/储物袋 道具 其他', data, true);

  assert.ok(view.text.includes('暂时无法查询此分类'));
  assert.ok(!view.commands.some(command => /^\/(?:锁定|解锁) /u.test(command)));
  assert.ok(view.commands.includes('/储物袋'));
});
