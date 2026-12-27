import { inspectMessage } from 'alemonjs/testing';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { build } from 'esbuild';
import { createPresentationHarness } from './helpers/framework-presentation.mjs';

const state = globalThis.__halfMonthPresentation = { sent: [], calls: [] };
const harness = createPresentationHarness(state);
const fixture = await build({
  entryPoints: ['src/response/halfMonthActivity/res.ts'],
  bundle: true, write: false, platform: 'node', format: 'esm',
  banner: { js: `import { createRequire as testRequire } from 'node:module'; const require = testRequire(${JSON.stringify(import.meta.url)});` },
  plugins: [{ name: 'half-month-transport-seam', setup(builder) {
    builder.onResolve({ filter: /^alemonjs$/ }, () => ({ path: pathToFileURL(resolve('node_modules/alemonjs/lib/index.js')).href, external: true }));
    builder.onResolve({ filter: /^@src\/(api\/bot\/client|response\/config)$/ }, args => ({ path: args.path, namespace: 'fixture' }));
      builder.onResolve({ filter: /^\.\/client$/ }, args => args.importer.endsWith('/api/bot/identity.ts')
        ? { path: '@src/api/bot/client', namespace: 'fixture' }
        : undefined);
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: `
      export const selects = ['message.create','private.message.create','interaction.create','private.interaction.create'];
      export class BackendAPIError extends Error {}
      export function writeContext() { return { requestId: 'trace', idempotencyKey: 'test-operation' }; }
      export async function requestBackend(bid, op, args) {
        const fixture = globalThis.__halfMonthPresentation;
        if (op === 'getRobotIdentity') {
          fixture.identityCalls.push(bid);
          return { bid, account: { status: 'registered', playerId: 7 } };
        }
        fixture.calls.push({ op, args });
        return fixture.replies[op];
      }
    ` }));
  } }]
});
const handler = (await import('data:text/javascript;base64,' + Buffer.from(fixture.outputFiles[0].text).toString('base64'))).default;
const reference = 'r1_3w5e11264sgsf_hm_1y2p0ij32e8e7_0123456789abcdef01234567';
const get = 'get_players_id_half_month_activity';
const preview = 'post_players_id_half_month_activity_preview';
const confirm = 'post_players_id_half_month_activity_confirm';
const product = { id: 'jade-item-76', currency: 'JADE', price: 35, limit: 2, reward: { name: '换词符', quantity: 1 } };
const overview = {
  month: '2026-11', day: 7, startsAt: '2026-11-15T00:00:00+08:00', endsAt: '2026-11-22T00:00:00+08:00',
  jade: 98, makeupPrice: 1, unopened: [], products: [product],
  task: { name: '打理灵田', action: 'farm_work', tiers: [{ count: 1, jade: 4 }, { count: 2, jade: 5 }, { count: 3, jade: 6 }] },
  progress: { signs: [null, {}, {}, {}, {}, {}, {}], taskCounts: [0, 0, 0, 0, 0, 0, 2], taskJade: [0, 0, 0, 0, 0, 0, 9], bought: {} }
};

async function render(command, replies) {
  Object.assign(state, { sent: [], calls: [], identityCalls: [], replies });
  const result = await harness.run(handler, { name: 'message.create', UserId: 'fixture', isPrivate: true, MessageText: command });
  assert.equal(result.messages.length, 1);
  assert.ok(result.messages[0].nodes.length);
  const nodes = result.messages[0].nodes;
  const commands = [];
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'MD.button') commands.push(node.options.data);
    Object.values(node).forEach(visit);
  }
  visit(nodes);
  return { text: JSON.stringify(nodes), commands, view: inspectMessage(nodes), nodes };
}

test('activity overview shows tier progress and navigates to farm and shop', async () => {
  const result = await render('/半月活动', { [get]: overview });
  assert.match(result.text, /打理灵田/);
  assert.match(result.text, /已获 9 仙玉/);
  assert.ok(result.commands.includes('/我的灵田'));
  assert.ok(result.commands.includes('/半月活动 商店'));
});

test('opening the activity before launch resolves the QQ player identity before requesting the overview', async () => {
  const result = await render('/半月活动', { [get]: { ...overview, day: 0, task: undefined, products: undefined } });
  assert.deepEqual(state.identityCalls, ['fixture']);
  assert.equal(state.calls[0].args.path.id, 7);
  assert.match(result.text, /未开放/);
  assert.match(result.text, /11-15 00:00/);
});

test('shop keeps product numbers across filters and puts currency switches after pagination', async () => {
  const spring = { id: 'spring', currency: 'JADE', price: 18, limit: 10, reward: { name: '灵泉液', quantity: 3, category: 'item', itemId: 25 } };
  const staff = { id: 'staff', currency: 'SPIRIT_MILK', price: 980, limit: 1, reward: { name: '星落杖', quantity: 1, category: 'soul_artifact', soulArtifactId: 17 } };
  const shelf = { ...overview, products: [staff, product, { ...product, id: 'second' }, { ...product, id: 'third' }, spring] };
  const first = await render('/半月活动 商店 仙玉', { [get]: shelf });
  assert.ok(first.commands.includes('/半月活动 兑换 2'));
  assert.ok(first.commands.indexOf('/半月活动 商店 仙玉 2') < first.commands.indexOf('/半月活动 商店 道晶'));
  const second = await render('/半月活动 商店 仙玉 2', { [get]: shelf });
  assert.match(second.text, /▸\s*仙玉/);
  assert.match(second.text, /余额：98 仙玉/);
  assert.match(second.text, /灵泉液 ×3/);
  assert.match(second.text, /18 仙玉／份 · 本月剩余 10／10 份/);
  assert.ok(second.commands.includes('/半月活动 兑换 5'));
  assert.ok(second.commands.includes('/物品详情 物品 25'));

  shelf.progress = { ...shelf.progress, bought: { staff: 1 } };
  const sold = await render('/半月活动 商店 道晶', { [get]: shelf });
  assert.match(sold.text, /本月已兑完/);
  assert.ok(sold.commands.includes('/图鉴详情 本命 17'));
  assert.ok(!sold.commands.some(command => command.startsWith('/半月活动 兑换')));
});

test('shop confirmation round-trips a complete server reference within QQ budget', async () => {
  const quote = { ref: reference, currency: 'JADE', price: 35, reward: product.reward, expiresAt: overview.endsAt };
  const view = await render('/半月活动 兑换 1', { [get]: overview, [preview]: quote });
  const command = view.commands.find(value => value.startsWith('/半月活动 确认 '));
  assert.equal(command, `/半月活动 确认 ${reference}`);
  assert.ok([...command].length <= 80);
  assert.match(view.text, /仙玉 ×35/);
  assert.ok(view.commands.includes('/半月活动 商店'));
  assert.deepEqual(state.calls[1].args.body, { month: '2026-11', productId: product.id });
  const receipt = await render(command, { [confirm]: { purchase: { issued: [{ name: '换词符', amount: 1 }] } } });
  assert.match(receipt.text, /兑换成功/);
  assert.deepEqual(state.calls[0].args.body, { ref: reference });

  const truncated = await render(command.slice(0, -1), {});
  assert.match(truncated.text, /确认编号无效/);
  assert.equal(state.calls.length, 0);
  const invalid = await render('/半月活动 确认 SAFE_PLACEHOLDER', {});
  assert.doesNotMatch(invalid.text, /SAFE_PLACEHOLDER/);
  assert.equal(state.calls.length, 0);
});

test('makeup confirmation displays the cost and reuses the server reference', async () => {
  const quote = { ref: reference, day: 1, currency: 'SPIRIT_MILK', price: 1, checkin: { crystals: 250, jade: 10 }, expiresAt: overview.endsAt };
  const view = await render('/半月活动 补签 1', { [get]: overview, [preview]: quote });
  const command = view.commands.find(value => value.startsWith('/半月活动 确认 '));
  assert.equal(command, `/半月活动 确认 ${reference}`);
  assert.ok([...command].length <= 80);
  assert.match(view.text, /道晶 ×1/);
  assert.match(view.text, /灵晶 ×250/);
  assert.ok(view.commands.includes('/半月活动'));
  assert.deepEqual(state.calls[1].args.body, { month: '2026-11', day: 1 });
  const receipt = await render(command, { [confirm]: { day: 1, sign: { signs: [quote.checkin] } } });
  assert.match(receipt.text, /第 1 天已补签/);
  assert.deepEqual(state.calls[0].args.body, { ref: reference });
});

test('全勤奖励已计入服务端灵晶总额，签到和补签只标注一次', async () => {
  const signs = [null, null, null, null, null, null, { crystals: 3000, fullAttendanceCrystals: 1500, jade: 10 }];
  const normal = await render('/半月活动 签到 7 2026-11', { post_players_id_half_month_activity_sign: { signs } });
  const makeup = await render(`/半月活动 确认 ${reference}`, { [confirm]: { day: 7, sign: { signs } } });
  for (const receipt of [normal, makeup]) {
    assert.match(receipt.text, /灵晶 ×3000（含全勤 \+1500）/);
    assert.doesNotMatch(receipt.text, /4500/);
  }
});

test('春节本命物显示折前价、共享次数及按实付回收上限', async () => {
  const folder = process.env.SPRING_V4_OUTPUT;
  const offer = { original: 3280, shared: true, recovery: 2361, note: '两期共享，每款仅优惠一次' };
  const blade = { id: 'blade', currency: 'SPIRIT_MILK', price: 2624, limit: 1, offer, reward: { name: '嗜血刃', category: 'soul_artifact', quantity: 1, soulArtifactId: 1059 } };
  const [o, q] = folder ? JSON.parse(readFileSync(folder + '/preview.json', 'utf8'))
    : [{ ...overview, springSale: true, products: [blade] }, { ...blade, ref: reference, productId: blade.id, expiresAt: overview.endsAt }];
  const page = 1 + Math.floor(o.products.filter(p => p.currency === q.currency).findIndex(p => p.id === q.productId) / 3);
  const list = await render('/半月活动 商店 道晶 ' + page, { [get]: o });
  const action = '/半月活动 兑换 ' + (1 + o.products.findIndex(p => p.id === q.productId));
  assert.ok(list.commands.includes(action));
  assert.match(list.view.text, /3280 → 2624/);
  const dialog = await render(action, { [get]: o, [preview]: q });
  assert.match(dialog.view.text, /两期共享.*2361/s);
  assert.ok(dialog.commands.includes('/半月活动 确认 ' + q.ref));
  for (const v of [list, dialog]) assert.ok(v.commands.every(c => [...c].length <= 80));
  if (folder) writeFileSync(folder + '/bubbles.json', JSON.stringify([list, dialog].map(v => v.nodes)), { mode: 0o600 });
});
