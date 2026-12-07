import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('商会与商铺路由使用服务端预览，点击原确认携带同一引用', async t => {
  const ref = 'r1_1_mg_myp9kc10_00aabbccddeeff1122334455';
  const { app } = await gameFixture(t, request => {
    assert.match(request.path, /merchant\.command$/);
    const args = request.body.arguments as Record<string, unknown>;
    const { reference, period, fundingIssueId, lotId } = args;
    if (args.action === 'create' && args.name) {
      assert.deepEqual(args, { action: 'create', name: '青禾丹房' });
    }
    if (args.action === 'source-preview') {
      assert.deepEqual(args, { action: 'source-preview', objectId: 3 });
    }
    if (args.action === 'source-reclaim') {
      assert.deepEqual(args, { action: 'source-reclaim', objectId: 7 });
    }
    if (args.action === 'confirm') { assert.equal(reference, ref); }
    if (args.action === 'invite-role') {
      assert.deepEqual(args, {action:'invite-role', guildId:12, objectId:37, period:'purchaser', unitPrice:200});
    }
    if (args.action === 'close-books') {
      assert.deepEqual(args, { action:'close-books',guildId:12,amount:0,reserveCash:200 });
    }
    if (args.action === 'propose-issue') {
      assert.deepEqual(args,{action:'propose-issue',guildId:12,quantity:40,unitPrice:8,amount:40,period:'procurement'});
    }
    if (args.action === 'trade-order') {
      assert.deepEqual(args,{action:'trade-order',guildId:12,objectId:2,quantity:4,unitPrice:12,period:'buy'});
    }
    if (args.action === 'propose-resolution' && period === 'delist') {
      assert.deepEqual(args,{action:'propose-resolution',guildId:12,period:'delist'});
    }
    if (args.action === 'retail-refund') {
      assert.deepEqual(args,{action:'retail-refund',guildId:12,objectId:37,quantity:2});
    }
    if (args.action === 'procure' && fundingIssueId) {
      assert.deepEqual(args,{action:'procure',guildId:12,fundingIssueId:4,objectId:37,quantity:2,unitPrice:80});
    }
    if (args.action === 'propose-resolution' && period === 'elect') {
      assert.deepEqual(args,{action:'propose-resolution',guildId:12,objectId:37,period:'elect'});
    }
    if (args.action === 'vote-wage') {
      assert.deepEqual(args,{action:'vote-wage',guildId:12,objectId:7,period:'yes'});
    }
    if (args.action === 'propose-wage') {
      assert.deepEqual(args,{action:'propose-wage',guildId:12,objectId:7,amount:25});
    }
    if (args.action === 'review-supply') {
      assert.deepEqual(args,{action:'review-supply',guildId:12,objectId:7,period:'yes'});
    }
    if (args.action === 'place-preorder') {
      assert.deepEqual(args,{action:'place-preorder',guildId:12,objectId:37,quantity:2,unitPrice:120});
    }
    if (args.action === 'buy-lot') { assert.deepEqual(args,{action:'buy-lot',guildId:12,objectId:37,quantity:2}); }
    if (args.action === 'supply') {
      assert.deepEqual(args, { action: 'supply', guildId: 12, objectId: 37, quantity: 3, ...(lotId ? { lotId: 7 } : {}) });
    }
    return businessEnvelope(request.bid, {
      title: '商会',
      lines: [args.action === 'confirm' ? '结果：出资已入公账' : '状态：查看商会'],
      buttons: [{ label: '确认出资', command: '/商会 确认 ' + ref }, { label: '返回商会', command: '/商会' }]
    });
  });
  await app.mount({responseRouter:app.run(createGameRouter).router});
  for (const text of ['/商会', '/商铺', '/商会 创办','/商会 供货 12 37 3',
    '/商会 创办 青禾丹房',
    '/商会 备货 3',
    '/商会 我的备货',
    '/商会 取回备货 7',
    '/商会 供货 12 37 3 7',
    '/商会 供货报价 12 37 3 7',
    '/商会 供货报价 12 37 2',
    '/商会 复核报价 12 7 同意','/商会 邀请岗位 12 37 采购员 200','/商会 接受岗位 12',
    '/商会 结账 12 0 200',
    '/商会 分红 12',
    '/商会 提议发行 12 40 8 40 采购',
    '/商会 专项求购 12 4 37 2 80',
    '/商会 用款 12 4',
    '/商会 认购 12 1 30',
    '/商会 买股 12 2 4 12',
    '/商会 行情 12',
    '/证券所',
    '/证券所 12',
    '/商会 提议处置 12 退市',
    '/商会 提议换届 12 37',
    '/商会 接任会长 12 2',
    '/商会 结业清算 12 2','/商铺 12','/商铺 购买 12 37 2',
    '/商铺 订单 12',
    '/商会 工作回执 12',
    '/商会 工钱 12',
    '/商会 约定工钱 12 7 25',
    '/商会 复核工钱 12 7 同意',
    '/商会 领取工钱 12 7',
    '/商会 撤回工钱 12 7',
    '/商铺 订货 12 37 2 120',
    '/商会 交订货 12 8 37 1',
    '/商铺 退货 12 37 2','/商会 确认 '+ref]) {
    const input = { text, platform: 'qq-bot' };
    const personal = ['/商会 创办', '/商铺 订单 ', '/商会 分红 ', '/商会 工钱 ', '/商会 工作回执 ', '/商会 我的备货'].some(prefix => text.startsWith(prefix));
    const event = personal ? app.events.privateMessage(input) : app.events.groupMessage(input);
    const result = await app.dispatch(event);
    assert.deepEqual(result.errors,[]);
    assert.match(result.messages[0].text,text.includes('确认')?/出资已入公账/:/查看商会/);
    assert.ok(result.messages[0].commands.includes('/商会 确认 '+ref));
  }
});

test('公告卡可在群里打开，结账卡的个人回执由私聊获取', async t => {
  const requests: Record<string, unknown>[] = [];
  const { app } = await gameFixture(t, request => {
    const args = request.body.arguments as Record<string, unknown>;
    requests.push(args);

    return businessEnvelope(request.bid, args.action === 'announcement'
      ? {
        title: '青禾丹房 · 本期结账',
        lines: ['本期分红 0 灵晶'],
        buttons: [{ label: '查看本人分红', command: '/商会 分红 12 4' }]
      }
      : { title: '我的商会分红', lines: ['登记 4 股 · 实收 0 灵晶'], buttons: [] });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const card = await app.dispatch(app.events.groupMessage({ text: '/商会 公告 12 结账 4', platform: 'qq-bot' }));
  assert.deepEqual(card.errors, []);
  assert.ok(card.messages[0].commands.includes('/商会 分红 12 4'));
  const group = await app.dispatch(app.events.groupMessage({ text: '/商会 分红 12 4', platform: 'qq-bot' }));
  assert.match(group.messages[0].text, /私聊机器人发送/);
  assert.equal(requests.length, 1);
  const receipt = await app.dispatch(app.events.privateMessage({ text: '/商会 分红 12 4', platform: 'qq-bot' }));
  assert.match(receipt.messages[0].text, /登记 4 股/);
  assert.deepEqual(requests, [
    { action: 'announcement', guildId: 12, period: 'settlement', objectId: 4 },
    { action: 'dividends', guildId: 12, objectId: 4 }
  ]);
});

test('个人商会明细在群里提示私聊并保留对应指令', async t => {
  const requests: Record<string, unknown>[] = [];
  const { app } = await gameFixture(t, request => {
    requests.push(request.body.arguments as Record<string, unknown>);
    return businessEnvelope(request.bid, {
      title: '个人明细',
      lines: ['个人持有 37 股'],
      buttons: []
    });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    ['/商会 分红 12', 'dividends'],
    ['/商会 工钱 12', 'wages'],
    ['/商会 工作回执 12', 'wage-work'],
    ['/商会 我的备货', 'source-stock'],
    ['/商会 岗位 12', 'staff'],
    ['/商会 订货单 12', 'preorders'],
    ['/商铺 我的订货 12', 'my-preorders']
  ] as const;
  for (const [text, action] of cases) {
    const before = requests.length;
    const input = { text, platform: 'qq-bot' };
    const group = await app.dispatch(app.events.groupMessage(input));

    assert.deepEqual(group.errors, [], text);
    assert.equal(requests.length, before, text);
    assert.ok(group.messages[0].text.includes(`私聊机器人发送 ${text}`), text);
    assert.ok(group.messages[0].commands.includes(action === 'my-preorders' ? '/商铺 12' : '/商会'), text);

    const privateView = await app.dispatch(app.events.privateMessage(input));

    assert.deepEqual(privateView.errors, [], text);
    assert.equal(requests.at(-1)?.action, action);
    assert.match(privateView.messages[0].text, /个人持有 37 股/);
  }
});

test('商铺搜索按服务端报价打开购买入口并按原关键词翻页', async t => {
  const searchRef = 'r1_1_mgs_myp9kc10_00aabbccddeeff1122334455';
  const requests: Record<string, unknown>[] = [];
  const { app } = await gameFixture(t, request => {
    const args = request.body.arguments as Record<string, unknown>;
    requests.push(args);

    return businessEnvelope(request.bid, {
      title: '商铺 · 搜货',
      lines: [],
      buttons: [{ label: '返回商铺', command: '/商铺' }],
      shopSearch: {
        current: args.page,
        hasNext: args.page === 1,
        command: `/商铺 搜货 第{page}页 ${searchRef}`,
        offers: [
          {
            title: '培元草 · 青禾丹房',
            id: 17,
            lines: ['现货 2 件 · 单价 13 灵晶'],
            button: { label: '查看购买', command: '/商铺 购买 12 17 1' }
          }
        ]
      }
    });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const first = await app.dispatch(app.events.groupMessage({ text: '/商铺 搜货 培元草', platform: 'qq-bot' }));
  assert.deepEqual(first.errors, []);
  assert.match(first.messages[0].text, /现货 2 件/);
  assert.ok(first.messages[0].commands.includes('/商铺 购买 12 17 1'));
  assert.ok(first.messages[0].commands.includes(`/商铺 搜货 第2页 ${searchRef}`));
  const next = await app.dispatch(app.events.groupMessage({ text: `/商铺 搜货 第2页 ${searchRef}`, platform: 'qq-bot' }));
  assert.deepEqual(next.errors, []);
  assert.ok(next.messages[0].commands.includes(`/商铺 搜货 第1页 ${searchRef}`));
  assert.deepEqual(requests, [
    { action: 'search-shops', query: '培元草', page: 1 },
    { action: 'search-shops', reference: searchRef, page: 2 }
  ]);
});
