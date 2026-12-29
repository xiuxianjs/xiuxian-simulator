import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import ranking from '../../src/response/shop/playerShop/ranking/res';
import rename from '../../src/response/shop/playerShop/rename/res';
import description from '../../src/response/shop/playerShop/description/res';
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
  const bubble = { currencies, shop: { ...shop, shopId: 3, activeListings: 11, level: 2 }, items: [{ ...item, attributeText: '攻击 +7' }], pagination };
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
  assert.match(inspectMessage(compact).text, /小铺 #3/);
  assert.match(inspectMessage(compact).text, /在售 11 件/);
  assert.deepEqual(inspectMessage(compact).commands.slice(-5), ['/我','/属性面板','/查看主线','/我的活动','/商店']);
  const legacy = inspectMessage(await render({ ...bubble, shop }));
  assert.match(legacy.text, /小铺/);
  assert.doesNotMatch(legacy.text, /undefined/);
  const empty = inspectMessage(await render({ ...bubble, items: [] }));
  assert.match(empty.text, /暂无在售商品/);
  const failed = inspectMessage(await render({}));
  assert.match(failed.text, /加载失败/);
  assert.ok(failed.commands.includes('/逛店 2 2'));
  assert.ok(inspectMessage(compact).commands.includes('/选购 42'));
  assert.ok(inspectMessage(compact).commands.includes('/逛店 2 3'));
  assert.ok(requests.every(req => (req.body.arguments as Record<string, unknown>).projection === 'bubble'));
});

test('小店热度榜按页请求兼容完整榜单和越界页', async t => {
  let data: unknown;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));

  for (const [total, requested] of [[0, 1], [6, 2], [13, 99], [20, 4]]) {
    const rows = Array.from({ length: total }, (_, i) => ({
      rank: i + 1, shopName: '小店' + i, ownerName: '店主', heatScore: 12, totalSales: 4, levelName: '良品商号'
    }));
    const event = app.events.privateMessage({ text: `/小店排行 ${requested}`, platform: 'qq-bot' });

    data = rows;
    const old = await app.runHandler(ranking, event);
    const offset = Math.max(0, Math.min(requested, Math.ceil(total / 5)) - 1) * 5;

    data = { items: rows.slice(offset, offset + 5), total };
    const next = await app.runHandler(ranking, event);

    assert.equal(requests.at(-1)?.listPage, `v1/${Math.min(4, requested)}`);
    assert.deepEqual(requests.at(-1)?.body.arguments, {});
    assert.deepEqual(next.messages[0].nodes, old.messages[0].nodes);
    assert.ok(inspectMessage(next.messages[0].nodes).text.includes(total ? '小店' + offset : '暂无店铺上榜'));
  }
});

test('小店编辑读取当前资料，审核拒绝和未知结果不回显提交内容', async t => {
  let data: unknown;
  let reason = '';
  const { app, requests } = await gameFixture(t, r => reason
    ? businessEnvelope(r.bid, undefined, [{ title: '', heading: '', text: reason, buttons: [], advice: [] }])
    : businessEnvelope(r.bid, data));
  for (const [handler, cmd, field] of [[rename, '命名店铺', '店铺名称'], [description, '店铺简介', '店铺简介']] as const) {
    const run = async (text: string) => inspectMessage((await app.runHandler(handler, app.events.privateMessage({ text, platform: 'qq-bot' }))).messages[0].nodes);
    reason = '';
    data = { edit: field, shopId: 3, name: '青云小铺', description: '欢迎光临' };
    const edit = await run('/' + cmd);
    assert.deepEqual(requests.at(-1)?.body.arguments, { edit: true });
    assert.match(edit.text, /青云小铺 #3/);
    assert.match(edit.text, /欢迎光临/);
    assert.ok(edit.commands.includes('/我的小店') && edit.commands.includes('/' + cmd + ' '));
    assert.deepEqual(edit.commands.slice(-5), ['/我','/属性面板','/查看主线','/我的活动','/商店']);
    reason = field + '未通过审核，请修改后重试';
    const rejected = await run('/' + cmd + ' 测试内容');
    assert.match(rejected.text, /审核拒绝/);
    assert.doesNotMatch(JSON.stringify(rejected), /测试内容/);
    reason = '';
    data = {};
    const unknown = await run('/' + cmd + ' 测试内容');
    assert.match(unknown.text, /结果待核对/);
    assert.ok(unknown.commands.includes('/我的小店'));
    assert.ok(!unknown.commands.some(c => c.startsWith('/' + cmd)));
  }
});
