import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import handler from '../../src/response/market/list/res';
import myListings from '../../src/response/market/my/res';
import { createMarketCommandBar, marketSearchCommand, parseMarketCommand } from '../../src/response/market/command';
import { createGameRouter } from '../../src/router';
import type { MarketBrowseItem } from '../../src/api/schemas/market-browse-query';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });

const controlRows = [
  ['我的上架', '记录', '搜索'],
  ['全部', '道具', '材料', '装备', '天工', '功法', '本命', '鱼类', '灵宠'],
  ['价格升序', '价格降序'],
  ['品级升序', '品级降序']
];
const browse = (page = 1, items: MarketBrowseItem[] = []) => ({
  view: 'browse', spiritsCrystal: 500, quota: { dailyLimit: 10, dailyUsed: 0, remaining: 10 },
  items, pagination: { currentPage: page, totalPages: items.length ? 2 : 1, total: items.length ? 6 : 0 }
});
const item: MarketBrowseItem = {
  listingId: 302, sellerUserId: 2, sellerName: '清霜', itemCategory: 'item', itemCategoryLabel: '丹药',
  itemType: 'prop', itemSubtype: 'pill', templateItemId: 38, itemName: '培元丹', quantity: 1,
  unitPriceAmount: 200, currencyCode: 'SPIRIT_CRYSTAL', currencyName: '灵晶', canPurchase: true,
  purchaseUnavailableReason: null, upgradeHint: '', attributeAvailable: false, attributes: null, attributeView: null,
  createdAt: '2026-10-22T09:00:00+08:00', expiresAt: null
};

test('搜索无结果时可见回复不复述关键词', async t => {
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, browse()));
  const result = await app.runHandler(handler, app.events.groupMessage({ text: '/珍宝楼 搜索 回显占位词', platform: 'qq-bot' }));
  const message = result.messages[0];
  assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(message.nodes);
  assert.match(view.text, /未找到匹配结果/);
  assert.doesNotMatch(view.text, /回显占位词/);
  assert.ok(view.commands.every(command => !command.includes('回显占位词')));
  assert.equal((requests[0].body.arguments as Record<string, unknown>).keyword, '回显占位词');
});

test('旧服务端缺少搜索编号时保留结果并安全退出翻页', async t => {
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, browse(1, [item])));
  const result = await app.runHandler(handler, app.events.privateMessage({ text: '/珍宝楼 搜索 回显占位词', platform: 'qq-bot' }));
  const message = result.messages[0];
  assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(message.nodes);
  assert.match(view.text, /培元丹/);
  assert.match(view.text, /搜索翻页暂不可用/);
  assert.ok(view.commands.every(command => !command.includes('回显占位词') && !command.startsWith('/珍宝楼 续 ')));
});

test('珍宝楼搜索续查命令在最大支持页码下符合 QQ 字符预算', () => {
  const ref = 'r1_3w5e11264sgsf_ms_m12345678_0123456789abcdef01234567';
  const command = marketSearchCommand(ref, '价格降序', Number.MAX_SAFE_INTEGER);
  assert.equal([...command].length, 80);
  assert.equal(Buffer.byteLength(command, 'utf8'), 88);
  const parsed = parseMarketCommand(command);
  assert.equal(parsed?.searchReference, ref);
  assert.equal(parsed?.page, Number.MAX_SAFE_INTEGER);
});

for (const privateChat of [true, false]) {
  test(`普通、分类和搜索默认按最新查询，气泡只保留四行控件（${privateChat ? '私聊' : '群聊'}）`, async t => {
    const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, browse()));
    for (const command of ['/珍宝楼', '/珍宝楼 筛选 装备', '/珍宝楼 搜索 培元丹', '/珍宝楼 筛选 道具 丹药']) {
      const event = privateChat ? app.events.privateMessage({ text: command, platform: 'qq-bot' }) : app.events.groupMessage({ text: command, platform: 'qq-bot' });
      const result = await app.runHandler(handler, event);
      assert.equal(result.messages.length, 1);
      const message = result.messages[0];
      assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
      assert.equal((requests.at(-1)?.body.arguments as Record<string, unknown>).sort, 'latest');
      const buttons = message.nodes.flatMap(n => n.type === 'Markdown' ? n.value : []).flatMap(n => n.type === 'MD.button' ? [n.value] : []);
      const parsed = parseMarketCommand(command); assert.ok(parsed);
      assert.deepEqual(buttons, [...controlRows.flat().map(label => `‹${label === (parsed.primaryCategoryCN ?? '全部') ? '▸' : ''}${label}›`), ...(parsed.mode === 'browse' ? [] : ['‹返回珍宝楼›'])]);
      assert.deepEqual(createMarketCommandBar(parsed).map(row => row.map(button => button.label)), controlRows);
      for (const button of createMarketCommandBar(parsed)[1]) {
        const category = parseMarketCommand(button.command ?? ''); assert.ok(category);
        assert.equal(category.sort, 'latest'); assert.equal(category.page, 1);
        assert.equal(category.secondaryCategoryCN, undefined);
      }
    }
    assert.equal(requests.length, 4);
  });
}

test('主动排序保留分类或关键词，翻页保留排序，切换分类重置为最新', async t => {
  const ref = 'r1_1_ms_m1234567_0123456789abcdef01234567';
  const { app, requests } = await gameFixture(t, r => {
    const args = r.body.arguments as Record<string, unknown>;
    return businessEnvelope(r.bid, {
      ...browse(Number(args.page), [item]),
      ...(args.keyword || args.searchReference ? { searchReference: ref } : {})
    });
  });
  const render = async (text: string) => {
    const result = await app.runHandler(handler, app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    return result.messages[0];
  };
  for (const initial of ['/珍宝楼 筛选 道具 丹药', '/珍宝楼 搜索 回显占位词']) {
    const first = await render(initial);
    assert.ok(inspectMessage(first.nodes).commands.every(command => !command.includes('回显占位词') && [...command].length <= 80));
    const controls = first.nodes.flatMap(n => n.type === 'Markdown' ? n.value : []);
    const sort = controls.find(n => n.type === 'MD.button' && n.value === '‹价格降序›');
    assert.ok(sort?.type === 'MD.button' && sort.options?.data);
    const sorted = await render(sort.options.data);
    const args = requests.at(-1)?.body.arguments as Record<string, unknown>;
    assert.equal(args.sort, 'price_desc');
    if (initial.includes('搜索')) {
      assert.equal(args.keyword, '');
      assert.equal(args.searchReference, ref);
    }
    else { assert.equal(args.categoryType, 'prop'); assert.equal(args.categorySubtype, 'pill'); }
    const pageCommand = inspectMessage(sorted.nodes).commands.find(c => c.endsWith(initial.includes('搜索') ? ' 2 2' : '价格降序 2')); assert.ok(pageCommand);
    await render(pageCommand);
    assert.deepEqual(requests.at(-1)?.body.arguments, { ...args, page: '2' });
    const material = sorted.nodes.flatMap(n => n.type === 'Markdown' ? n.value : []).find(n => n.type === 'MD.button' && n.value === '‹材料›');
    assert.ok(material?.type === 'MD.button' && material.options?.data);
    await render(material.options.data);
    assert.deepEqual(requests.at(-1)?.body.arguments, { view: 'browse', projection: 'bubble', categoryType: 'material', categorySubtype: '', keyword: '', sort: 'latest', page: '1' });
  }
});

test('最新结果保持服务端顺序，不在气泡中按低价重新排列', async t => {
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, browse(1, [item, { ...item, listingId: 301, unitPriceAmount: 10, createdAt: '2026-10-21T09:00:00+08:00' }])));
  const result = await app.runHandler(handler, app.events.privateMessage({ text: '/珍宝楼 筛选 道具', platform: 'qq-bot' }));
  assert.equal(result.messages.length, 1);
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  assert.equal((requests[0].body.arguments as Record<string, unknown>).sort, 'latest');
  const view = inspectMessage(result.messages[0].nodes);
  assert.ok(view.text.indexOf('【302】') < view.text.indexOf('【301】'));
});

test('珍宝楼鱼类沿用挂单行格式，查看页按挂单编号读取精确克重', async t => {
  const fish: MarketBrowseItem = {
    ...item, listingId: 801, itemCategory: 'fish', itemCategoryLabel: '鱼类', itemType: null, itemSubtype: null, templateItemId: null,
    itemName: '金须鲤', catchId: 'ff_' + 'a'.repeat(32), weightG: 1840, unitPriceAmount: 500,
    expiresAt: '2026-10-23T09:00:00+08:00'
  };
  const unavailable = { ...fish, listingId: 802, itemName: '青背鲫', catchId: 'ff_' + 'b'.repeat(32), weightG: 178, canPurchase: false,
    purchaseUnavailableReason: '商品仍在公示期' };
  let compact = false;
  const { app, requests } = await gameFixture(t, request => {
    if (request.path.endsWith('/market.browse')) {
      return businessEnvelope(request.bid, browse(1, [item, fish, unavailable]));
    }
    if (request.path.endsWith('/market.fish-detail')) {
      return businessEnvelope(request.bid, { ...fish, fishRealmName: '筑基' });
    }
    assert.ok(request.path.endsWith('/market.my-listings'));
    if (compact) {
      return businessEnvelope(request.bid, {
        items: [item, fish].map(row => ({
          listingId: row.listingId, itemCategory: row.itemCategory, itemCategoryLabel: row.itemCategoryLabel,
          itemName: row.itemName, quantity: row.quantity, unitPriceAmount: row.unitPriceAmount,
          totalPriceAmount: row.unitPriceAmount * row.quantity, currencyName: row.currencyName,
          expiresAt: row.expiresAt, displayTime: row.expiresAt ?? row.createdAt, weightG: row.weightG, lockTag: ''
        })),
        pagination: { currentPage: 1, totalPages: 2 }
      });
    }

    return businessEnvelope(request.bid, {
      items: [item, fish].map(row => ({ ...row, totalPriceAmount: row.unitPriceAmount * row.quantity, lockTag: '', lockedUntil: null, status: 1 })),
      pagination: { currentPage: 1, totalPages: 2, total: 6 }
    });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const render = async (response: typeof handler, text: string) => {
    const event = app.events.privateMessage({ text, platform: 'qq-bot' });
    const result = response === handler ? await app.dispatch(event) : await app.runHandler(response, event);

    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];

    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);

    return { ...inspectMessage(message.nodes), nodes: message.nodes };
  };
  const publicPage = await render(handler, '/珍宝楼');
  const detailCommand = publicPage.commands.find(command => command === '/珍宝楼 查看鱼类 801');

  assert.ok(detailCommand);
  const detailPage = await render(handler, detailCommand);
  const myPage = await render(myListings, '/我的上架');
  compact = true;
  assert.deepEqual(await render(myListings, '/我的上架'), myPage);

  if (process.env.FISH_MARKET_LIST_CAPTURE_OUTPUT) {
    writeFileSync(process.env.FISH_MARKET_LIST_CAPTURE_OUTPUT, JSON.stringify({
      source: 'QQ真实处理器发送节点；隔离市场响应夹具，未投递真实平台。', captures: { browse: publicPage, detail: detailPage, my: myPage }
    }, null, 2));
  }
  const assertRow = (page: typeof publicPage, expected: string[], action: string) => {
    const markdown = page.nodes.find(node => node.type === 'Markdown');

    assert.ok(markdown?.type === 'Markdown');
    const quote = markdown.value.find(node => node.type === 'MD.blockquote' && Array.isArray(node.value) &&
      node.value.some(part => part.type === 'MD.text' && part.value === expected[0]));

    assert.ok(quote?.type === 'MD.blockquote' && Array.isArray(quote.value), page.text);
    assert.deepEqual(quote.value.filter(node => node.type === 'MD.text').map(node => node.value).filter(line => line.trim()), expected);
    const button = quote.value.find(node => node.type === 'MD.button');

    assert.equal(button?.options?.data, action);
    assert.equal(button?.options?.autoEnter, false);
    assert.ok(!Object.hasOwn(button?.options ?? {}, 'show'));
    assert.ok([...action].length <= 80);
  };

  assertRow(publicPage, ['【801】【鱼类】 金须鲤', '重量：1.840 kg · 境界：凡鱼', '整尾价格：500 灵晶  卖家：清霜'], '/选购 801 1');
  assertRow(publicPage, ['【802】【鱼类】 青背鲫', '重量：0.178 kg · 境界：凡鱼', '整尾价格：500 灵晶  卖家：清霜', '状态：商品仍在公示期'], '/珍宝楼 查看鱼类 802');
  assertRow(myPage, ['【鱼类】 金须鲤 · 上架 #801', '剩余数量：1', '重量：1.840 kg', '单价：500 灵晶  总价：500 灵晶', '到期时间：2026-10-23 09:00:00'], '/交易下架 801');
  assert.doesNotMatch(publicPage.text, /金须鲤 #801|青背鲫 #802/);
  assert.match(detailPage.text, /珍宝楼 · 鱼类详情/);
  assert.match(detailPage.text, /【801】金须鲤 #ff_a{32}/);
  assert.match(detailPage.text, /境界：筑基/);
  assert.match(detailPage.text, /重量：1\.840 kg/);
  assert.deepEqual(detailPage.commands, ['/珍宝楼', '/我', '/属性面板', '/查看主线', '/我的活动', '/商店']);
  assert.match(publicPage.text, /【302】【丹药】 培元丹×1/);
  assert.match(myPage.text, /【丹药】 培元丹 · 上架 #302/);
  assert.ok(publicPage.commands.includes('/选购 302'));
  assert.ok(publicPage.commands.includes('/珍宝楼 2'));
  assert.ok(myPage.commands.includes('/交易下架 302'));
  assert.ok(myPage.commands.includes('/我的上架 2'));
  assert.ok(!publicPage.commands.some(command => command.startsWith('/选购 802')));
  assert.ok(publicPage.commands.includes('/珍宝楼 查看鱼类 802'));
  assert.deepEqual(requests.map(request => request.body.arguments), [
    { view: 'browse', projection: 'bubble', categoryType: '', categorySubtype: '', keyword: '', sort: 'latest', page: '1' }, { listingId: 801 }, { page: 1, projection: 'bubble' }, { page: 1, projection: 'bubble' }
  ]);
});

test('鱼类详情拒绝不合法编号和错挂单的返回数据', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
    listingId: 802, itemName: '金须鲤', catchId: 'ff_' + 'a'.repeat(32), weightG: 1840,
    fishRealmName: '筑基', unitPriceAmount: 500, currencyName: '灵晶', sellerName: '清霜'
  }));
  const render = async (text: string) => {
    const result = await app.runHandler(handler, app.events.privateMessage({ text, platform: 'qq-bot' }));

    assert.equal(result.messages.length, 1);

    return inspectMessage(result.messages[0].nodes);
  };

  for (const command of ['/珍宝楼 查看鱼类', '/珍宝楼 查看鱼类 0', '/珍宝楼 查看鱼类 9007199254740992', '/珍宝楼 查看鱼类 801 确认']) {
    assert.match((await render(command)).text, /请输入有效的鱼类挂单编号/);
  }
  assert.equal(requests.length, 0);
  const view = await render('/珍宝楼 查看鱼类 801');

  assert.match(view.text, /查看鱼类详情失败/);
  assert.doesNotMatch(view.text, /1\.840 kg/);
  assert.equal(view.commands[0], '/珍宝楼');
  assert.equal(requests.length, 1);
});

test('搜索缺参和旧筛选指令提示页也保留同样四行按钮', async t => {
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, { view: 'guide', spiritsCrystal: 500 }));
  for (const command of ['/珍宝楼 搜索', '/珍宝楼 筛选']) {
    const result = await app.runHandler(handler, app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    const buttons = result.messages[0].nodes.flatMap(n => n.type === 'Markdown' ? n.value : []).flatMap(n => n.type === 'MD.button' ? [n.value] : []);
    assert.deepEqual(buttons, controlRows.flat().map(label => `‹${label}›`));
    assert.equal((requests.at(-1)?.body.arguments as Record<string, unknown>).view, 'guide');
    assert.doesNotMatch(inspectMessage(result.messages[0].nodes).text, /示例|一级分类|二级分类/);
  }
});

test('珍宝楼完整与精简投影生成同样的文本和按钮', async t => {
  const full = browse(1, [{ ...item, attributeView: { attrText: '攻击 +7', hidden: false } }]);
  const projected = {
    ...full,
    items: [{
      listingId: item.listingId, sellerName: item.sellerName, itemCategory: item.itemCategory,
      itemCategoryLabel: item.itemCategoryLabel, templateItemId: item.templateItemId, itemName: item.itemName,
      quantity: item.quantity, unitPriceAmount: item.unitPriceAmount, currencyName: item.currencyName,
      canPurchase: item.canPurchase, attributeText: '攻击 +7'
    }]
  };
  let data: unknown = full;
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  const render = async () => {
    const result = await app.runHandler(handler, app.events.privateMessage({ text: '/珍宝楼', platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    return result.messages[0].nodes;
  };
  const original = await render();
  data = projected;
  const compact = await render();
  assert.equal(requests.length, 2);
  assert.equal((requests[1].body.arguments as Record<string, unknown>).projection, 'bubble');
  assert.deepEqual(compact, original);
  assert.match(inspectMessage(compact).text, /攻击 \+7/);
  assert.ok(Buffer.byteLength(JSON.stringify(projected)) < Buffer.byteLength(JSON.stringify(full)));
});

test('商品详情按挂单编号查询，区分可购买、受限、下架和加载失败', async t => {
  let data: unknown;
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,data));
  await app.mount({responseRouter:app.run(createGameRouter).router});
  for(const [payload,state,canBuy] of [
    [browse(1,[item]),'可选购',true],
    [browse(1,[{...item,canPurchase:false,purchaseUnavailableReason:'商品仍在公示期'}]),'商品仍在公示期',false],
    [browse(),'商品已下架或过期',false],
    [{},'加载失败',false]
  ] as const){
    data=payload;
    const result=await app.dispatch(app.events.privateMessage({text:'/交易所 查看商品 302',platform:'qq-bot'}));
    assert.deepEqual(result.errors,[]);
    const view=inspectMessage(result.messages[0].nodes);
    assert.ok(view.text.includes(state),view.text);
    assert.equal(view.commands.includes('/选购 302'),canBuy);
    assert.ok(view.commands.includes('/珍宝楼'));
    assert.deepEqual(view.commands.slice(-5),['/我','/属性面板','/查看主线','/我的活动','/商店']);
    assert.deepEqual(requests.at(-1)?.body.arguments,{view:'browse',projection:'bubble',listingId:302});
  }
  assert.equal(requests.length,4);
});

test('我的上架区分锁定、空页与加载失败，锁定时隐藏下架入口', async t => {
  const locked = { ...item, totalPriceAmount: item.unitPriceAmount, lockTag: '锁定中', lockedUntil: '2026-10-23T09:00:00+08:00', displayTime: item.createdAt };
  let data: unknown = { items: [locked], pagination: { currentPage: 1, totalPages: 1 } };
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  const run = async () => inspectMessage((await app.runHandler(myListings, app.events.privateMessage({ text: '/我的上架', platform: 'qq-bot' }))).messages[0].nodes);
  const page = await run();
  assert.match(page.text, /锁定至：2026-10-23 09:00:00/);
  assert.ok(!page.commands.includes('/交易下架 302'));
  assert.deepEqual(page.commands.slice(-5), ['/我','/属性面板','/查看主线','/我的活动','/商店']);
  data = { items: [], pagination: { currentPage: 1, totalPages: 0 } };
  assert.match((await run()).text, /暂无上架物品/);
  data = {};
  const failed = await run();
  assert.match(failed.text, /加载失败/);
  assert.ok(failed.commands.includes('/我的上架 1'));
});
