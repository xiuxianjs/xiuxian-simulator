import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { goTestFixture } from '../helpers/go-fixture.mjs';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

type CycleActor = 'cycle-owner' | 'cycle-clerk' | 'cycle-supplier' | 'cycle-customer' | 'cycle-investor';

type FormationActor = 'formation-owner' | 'formation-partner' | 'formation-third';

type WireReply = {
  actor: string;
  args: Record<string, unknown>;
  page: unknown;
};

test('商会经营和证券结算的实际 Go 回执可由本地 QQ 插件产物处理', async t => {
  const scratchRoot = fileURLToPath(new URL('../../.tmp/', import.meta.url));
  mkdirSync(scratchRoot, { recursive: true });
  const scratch = mkdtempSync(join(scratchRoot, 'merchant-guild-artifact-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const wirePath = join(scratch, 'merchant.json');
  const announcementPath = join(scratch, 'announcement.json');
  const tradePath = join(scratch, 'trade.json');
  const requotePath = join(scratch, 'requote.json');
  const fundingPath = join(scratch, 'funding.json');
  const refundPath = join(scratch, 'refund.json');
  const procurementPath = join(scratch, 'procurement.json');
  const exchangePath = join(scratch, 'exchange.json');
  const cyclePath = join(scratch, 'cycle.json');
  const formationPath = join(scratch, 'formation.json');
  const fixtures = ['TestMerchantVerifiedGuildSourceKeepsCustodyThroughSaleAndReclaim', 'TestMerchantAnnouncementShowsPublicSummaryAndKeepsOriginalRecord', 'TestMerchantTrading', 'TestMerchantProcurement', 'TestMerchantRetailRefund', 'TestMerchantExchangePaginatesEligibleGuilds', 'TestMerchantFullCycle', 'TestMerchantFormation'];
  const integrationPackage = './' + join('internal', 'service', 'merchantintegration');
  goTestFixture(
    ['test', '-ldflags=-s -w', '-p=1', integrationPackage, '-run', `^(${fixtures.join('|')})$`, '-count=1'],
    {
      cwd: fileURLToPath(new URL('../../../xiuxian-game-server/', import.meta.url)),
      env: {
        ...process.env,
        XIUXIAN_MERCHANT_SOURCE_WIRE_OUTPUT: wirePath,
        XIUXIAN_MERCHANT_ANNOUNCEMENT_WIRE_OUTPUT: announcementPath,
        XIUXIAN_MERCHANT_TRADE_WIRE_OUTPUT: tradePath,
        XIUXIAN_MERCHANT_REQUOTE_WIRE_OUTPUT: requotePath,
        XIUXIAN_MERCHANT_FUNDING_WIRE_OUTPUT: fundingPath,
        XIUXIAN_MERCHANT_REFUND_WIRE_OUTPUT: refundPath,
        XIUXIAN_MERCHANT_PROCUREMENT_WIRE_OUTPUT: procurementPath,
        XIUXIAN_MERCHANT_EXCHANGE_WIRE_OUTPUT: exchangePath,
        XIUXIAN_MERCHANT_CYCLE_WIRE_OUTPUT: cyclePath,
        XIUXIAN_MERCHANT_FORMATION_WIRE_OUTPUT: formationPath
      }
    }
  );
  const wire = [wirePath, announcementPath, tradePath, requotePath, fundingPath, refundPath, procurementPath, exchangePath, cyclePath, formationPath].flatMap(path => JSON.parse(readFileSync(path, 'utf8')) as WireReply[]);
  const output = join(scratch, 'lib');
  if (!process.env.XIUXIAN_MERCHANT_RELEASE_LIB) execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
    import { initConfig, getOptions, buildAndRun } from 'lvyjs';
    await initConfig();
    getOptions().build.dir = process.argv[1];
    await buildAndRun();
  `, output], { cwd: fileURLToPath(new URL('../../', import.meta.url)), maxBuffer: 8 * 1024 * 1024 });
  const { default: handler } = await import(pathToFileURL(join(process.env.XIUXIAN_MERCHANT_RELEASE_LIB ?? output, 'response/merchantGuild/res.js')).href);
  const unmatched: Array<{ bid: string; arguments: unknown }> = [];
  const { app, requests } = await gameFixture(t, request => {
    const index = wire.findIndex(entry => {
      // Go's wire fixture omits zero fields, while QQ submits both book-closing amounts.
      const args = entry.args.action === 'close-books' ? { amount: 0, reserveCash: 0, ...entry.args } : entry.args;

      return entry.actor === request.bid && isDeepStrictEqual(args, request.body.arguments);
    });

    if (index < 0) {
      unmatched.push({ bid: request.bid, arguments: request.body.arguments });

      return businessEnvelope(request.bid, undefined);
    }

    const [reply] = wire.splice(index, 1);

    return businessEnvelope(request.bid, reply.page);
  });

  const read = async (actor: 'owner' | 'seller' | 'buyer' | 'investor' | 'manager' | 'refresh-buyer' | 'refund-buyer' | 'supplier' | 'successor' | 'ticket-buyer' | 'directory-reader' | 'depth-reader' | CycleActor | FormationActor, text: string, expected: RegExp, options: { group?: boolean; local?: boolean } = {}) => {
    const before = requests.length;
    const input = { text, userId: actor, platform: 'qq-bot' } as const;
    const result = await app.runHandler(handler, options.group ? app.events.groupMessage(input) : app.events.privateMessage(input));

    assert.deepEqual(unmatched, [], text);
    assert.deepEqual(result.errors, [], text);
    assert.equal(requests.length, before + (options.local ? 0 : 1), text);

    if (!options.local) {
      assert.ok(requests.at(-1)?.path.endsWith('/merchant.command'), text);
    }

    assert.equal(result.messages.length, 1, text);
    const message = result.messages[0];

    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok, text);
    const rendered = inspectMessage(message.nodes);

    assert.match(rendered.text, expected, text);
    assert.ok(rendered.commands.every(command => [...command].length <= 80), text);

    return { ...rendered, nodes: message.nodes };
  };

  const button = (rendered: Awaited<ReturnType<typeof read>>, pattern: RegExp) => {
    const exact = rendered.commands.find(command => pattern.test(command));

    assert.ok(exact, `缺少按钮 ${pattern}`);

    return exact;
  };

  const source = await read('seller', '/商会 备货 1', /需 40 贡献/);
  const acquire = button(source, /^\/商会 确认备货 r1_/);
  const deposited = await read('seller', acquire, /精力丹 4 件已入本人备货批次 #1/);
  await read('seller', acquire, /宗门贡献实变 -30/);
  const stockCommand = button(deposited, /^\/商会 我的备货$/);

  await read('seller', stockCommand, /宗门兑换回执 #1/);
  await read('buyer', stockCommand, /暂无可用备货/);

  const supply = await read('seller', '/商会 供货 1 1 1 1', /预计实收 15 灵晶/);

  await read('seller', button(supply, /^\/商会 确认 r1_/), /实收 15 灵晶/);

  const warehouseHint = await read('owner', '/商会 仓库 1', /私聊机器人发送/, { group: true, local: true });

  assert.doesNotMatch(warehouseHint.text, /已拨柜/);
  const gatedWarehouse = await read('owner', '/商会 仓库 1', /仓库实存 1 件 · 已拨柜 1 件/);

  assert.match(gatedWarehouse.text, /采购许可未开放 · 售卖许可未开放/);
  assert.equal(button(gatedWarehouse, /^\/商会 撤架 1 1 1$/), '/商会 撤架 1 1 1');
  const olderWarehouse = await read('owner', '/商会 仓库 1 第2页', /本页暂无仓库实存/);

  assert.equal(button(olderWarehouse, /^\/商会 仓库 1 第1页$/), '/商会 仓库 1 第1页');

  const olderCounter = await read('buyer', '/商铺 1 第2页', /本页暂无可售货物/);

  assert.equal(button(olderCounter, /^\/商铺 1 第1页$/), '/商铺 1 第1页');
  const counter = await read('buyer', '/商铺 1', /开放 1 件/);
  const purchase = await read('buyer', button(counter, /^\/商铺 购买 1 1 1$/), /20 灵晶/);

  const points = await read('buyer', button(purchase, /^\/商会 确认 r1_/), /精力增加 30 点/);
  const pointOrder = button(points, /^\/商铺 订单 r1_/);
  const pointHint = await read('buyer', pointOrder, /私聊机器人发送/, { group: true, local: true });

  assert.doesNotMatch(pointHint.text, /精力增加 30 点/);
  const pointDetails = await read('buyer', pointOrder, /自动退货关闭/);

  assert.ok(pointDetails.commands.every(command => !command.startsWith('/商铺 退货')));


  const requoteArgs = wire.find(entry => entry.actor === 'refresh-buyer' && entry.args.action === 'buy-lot')?.args;

  assert.ok(requoteArgs);
  const beforeRefresh = await read('refresh-buyer', `/商铺 购买 ${requoteArgs.guildId} ${requoteArgs.objectId} 2`, /共 40 灵晶/);
  const refreshed = await read('refresh-buyer', button(beforeRefresh, /^\/商会 确认 r1_/), /原选 2 件，现可确认 1 件/);

  assert.match(refreshed.text, /今[日天]精力可再购 30 点/);
  assert.match(refreshed.text, /共 20 灵晶/);
  assert.ok(refreshed.commands.includes(`/商铺 ${requoteArgs.guildId}`));
  await read('refresh-buyer', button(refreshed, /^\/商会 确认 r1_/), /精力增加 30 点/);

  const offer = await read('seller', '/商会 供货报价 1 1 1 1', /托管精力丹 1 件/);

  await read('seller', button(offer, /^\/商会 确认 r1_/), /已托管/);

  const withdraw = await read('seller', '/商会 撤回报价 1 1', /退回原备货批次/);

  await read('seller', button(withdraw, /^\/商会 确认 r1_/), /退回原备货批次/);

  const remaining = await read('seller', stockCommand, /精力丹 3 件/);
  const reclaim = await read('seller', button(remaining, /^\/商会 取回备货 1$/), /3 件货物进入储物袋/);
  const confirmReclaim = button(reclaim, /^\/商会 确认取回 r1_/);

  await read('seller', confirmReclaim, /备货已取回/);
  await read('seller', confirmReclaim, /3 件货物进入储物袋/);

  const awaitingIssue = await read('investor', '/商会 公告 1 发行 1', /窗口已截止，等候结案/, { group: true });
  const issue = await read('investor', button(awaitingIssue, /^\/商会 公告 1 发行 1$/), /已退款/, { group: true });
  const issueReceipt = button(issue, /^\/商会 发行 1 1$/);

  assert.doesNotMatch(issue.text, /本人：/);
  await read('investor', issueReceipt, /本人.*16 灵晶.*已退回/);

  const loss = await read('investor', '/商会 公告 1 结账 1', /累计亏损 200 · 分红 0 灵晶/, { group: true });
  const dividend = button(loss, /^\/商会 分红 1 1$/);
  const dividendHint = await read('investor', dividend, /私聊机器人发送/, { group: true, local: true });

  assert.doesNotMatch(dividendHint.text, /登记 4 股/);
  await read('investor', dividend, /登记 4 股 · 实收 0 灵晶/);

  const quote = await read('investor', '/证券所 1', /窗口 #2 已结案，成交 0 股/, { group: true });
  assert.match(quote.text, /已知经营关联 5 股 · 双方无已知经营关联 0 股/);
  const report = await read('investor', button(quote, /^\/商会 商报 1$/), /独立买家 4 人 · 供货玩家 2 人/, { group: true });

  assert.match(report.text, /本期独立买家 3 人，上期 2 人中有 1 人本期复购/);
  assert.match(report.text, /上期原结独立买家 3 人，本期已结退款更正为 2 人/);
  assert.match(loss.text, /本期结账时独立买家 3 人/);
  assert.ok(report.commands.includes('/商会 公告 1 结账 1'));

  assert.match(report.text, /为早期成交，未记录经营关联/);
  assert.match(report.text, /上期 #1 · 净销售收入 900 · 税前盈亏 -200/);
  assert.doesNotMatch(report.text, /98765|98504/);
  const cashHint = await read('manager', '/商会 公账 1', /私聊机器人发送/, { group: true, local: true });

  assert.doesNotMatch(cashHint.text, /98765|98504/);
  await read('manager', '/商会 公账 1', /普通经营可用 98504 灵晶/);

  const personalOrder = button(quote, /^\/商会 委托 1$/);
  const hint = await read('investor', personalOrder, /私聊机器人发送/, { group: true, local: true });

  assert.doesNotMatch(hint.text, /到账 0 灵晶/);
  assert.ok(hint.commands.includes('/证券所 1'));
  await read('investor', personalOrder, /成交 0 股，到账 0 灵晶，余 5 股已解锁/);

  const window = await read('investor', button(quote, /^\/证券所 1 2$/), /成交 0 股，未成交委托已解锁/, { group: true });
  const roundReceipt = button(window, /^\/商会 委托 1 2$/);
  const privateHint = await read('investor', roundReceipt, /私聊机器人发送.*委托 1 2/, { group: true, local: true });

  assert.ok(privateHint.commands.includes('/证券所 1 2'));
  assert.doesNotMatch(privateHint.text, /到账 0 灵晶/);
  await read('investor', roundReceipt, /窗口 #2.*到账 0 灵晶，余 5 股已解锁/);

  const delisting = await read('investor', '/商会 公告 1 退市 1', /最后一轮 #5/, { group: true });
  const completedDelisting = await read('investor', button(delisting, /^\/商会 公告 1 退市 1$/), /本次退市已完成/, { group: true });

  await read('investor', button(completedDelisting, /^\/证券所 1 5$/), /成交 0 股/, { group: true });


  const proposal = wire.find(entry => entry.args.period === 'liquidation')?.args.objectId;

  assert.equal(typeof proposal, 'number');
  const closureCommand = `/商会 公告 1 结业 ${proposal}`;
  const closure = await read('investor', closureCommand, /清算中.*1 个库存批次待处置/, { group: true });
  const settledClosure = await read('investor', button(closure, /^\/商会 公告 1 结业 /), /清算已完成，共分配 1000 灵晶，股份已注销/, { group: true });
  const payout = button(settledClosure, /^\/商会 清算回执 1 /);
  const clearanceHint = await read('investor', payout, /私聊机器人发送/, { group: true, local: true });

  assert.doesNotMatch(settledClosure.text, /本人实收/);
  assert.doesNotMatch(clearanceHint.text, /实收 50 灵晶/);
  assert.ok(clearanceHint.commands.includes(closureCommand));
  await read('investor', payout, /本人实收 50 灵晶，原登记 5 股已注销/);


  const issueWithFunding = wire.find(entry => entry.args.action === 'issue-funding')?.args;

  assert.ok(issueWithFunding);
  const sourceIssue = await read('investor', `/商会 公告 ${issueWithFunding.guildId} 发行 ${issueWithFunding.objectId}`, /公账实收.*160 灵晶/, { group: true });
  const funding = await read('investor', button(sourceIssue, /^\/商会 用款 /), /关联订货 2 笔，累计交付 1／3 件/, { group: true });

  assert.match(funding.text, /订货实收 120，仍托管 0，已退 210 灵晶/);
  assert.ok(funding.commands.includes(`/商会 公告 ${issueWithFunding.guildId} 发行 ${issueWithFunding.objectId}`));
  const older = await read('investor', button(funding, /^\/商会 用款 .* 2$/), /仍托管 0、已退 90 灵晶/, { group: true });

  assert.match(older.text, /关联订货 2 笔/);
  assert.doesNotMatch(older.text, /second-order/);


  const orderConfirmation = wire.find(entry => entry.actor === 'refund-buyer' && entry.args.action === 'confirm')?.args.reference;

  assert.equal(typeof orderConfirmation, 'string');
  const purchaseReceipt = await read('refund-buyer', `/商会 确认 ${orderConfirmation}`, /实付 200 灵晶/);
  const originalOrder = await read('refund-buyer', button(purchaseReceipt, /^\/商铺 订单 r1_/), /还可申请退货 2 件/);
  const refundPreview = await read('refund-buyer', button(originalOrder, /^\/商铺 退货 .* 1$/), /每日、每周、每月原周期的购买记录各冲回 1 件/);
  const done = await read('refund-buyer', button(refundPreview, /^\/商会 确认 r1_/), /已退回 100 灵晶/);
  const refundReceipt = await read('refund-buyer', button(done, /^\/商铺 订单 r1_/), /商品已退回原批次仓库/);

  await read('refund-buyer', button(refundReceipt, /^\/商铺 订单 1 1$/), /原单共 2 件，已退 1 件/);


  const supplyConfirmation = wire.find(entry => entry.actor === 'supplier' && entry.args.action === 'confirm')?.args.reference;

  assert.equal(typeof supplyConfirmation, 'string');
  const supplyPaid = await read('supplier', `/商会 确认 ${supplyConfirmation}`, /实收 210 灵晶/);
  const closedOrder = await read('supplier', button(supplyPaid, /^\/商会 求购 1 1$/), /已交 3／8 件/, { group: true });

  assert.match(closedOrder.text, /培元草 · 一品，每件 70 灵晶/);
  assert.match(closedOrder.text, /余单已撤回/);
  assert.doesNotMatch(closedOrder.text, /实收 210 灵晶/);
  const supplierReceipt = button(closedOrder, /^\/商会 供货回执 1 1$/);
  const supplierHint = await read('supplier', supplierReceipt, /私聊机器人发送/, { group: true, local: true });

  assert.doesNotMatch(supplierHint.text, /实收 210 灵晶/);
  await read('supplier', supplierReceipt, /实收 210 灵晶/);

  const shiftHint = await read('successor', '/商会 交班 1', /私聊机器人发送/, { group: true, local: true });

  assert.doesNotMatch(shiftHint.text, /100 灵晶/);
  const shift = await read('successor', '/商会 交班 1', /未交 2 件/);

  assert.match(shift.text, /本人采购预算余 100 灵晶/);
  assert.match(shift.text, /由会长处理撤回/);


  const openWindow = await read('ticket-buyer', '/证券所 1 2', /接受限价委托/, { group: true });
  const fillOrder = button(openWindow, /^\/商会 填委托 1 2$/);
  const fillHint = await read('ticket-buyer', fillOrder, /私聊机器人发送/, { group: true, local: true });

  assert.doesNotMatch(fillHint.text, /可用灵晶 60|可卖 4 股/);
  const draft = await read('ticket-buyer', fillOrder, /可用灵晶 60/);

  assert.match(draft.text, /可卖 4 股/);
  const draftBuy = button(draft, /^\/商会 买股 1 2$/);
  const draftSell = button(draft, /^\/商会 卖股 1 2$/);
  const format = JSON.stringify(draft.nodes);

  const draftButtons = draft.nodes
    .flatMap(node => node.type === 'Markdown' ? node.value : [])
    .flatMap(node => node.type === 'MD.blockquote' && Array.isArray(node.value) ? node.value : [node]);

  for (const command of [draftBuy, draftSell]) {
    const buttonNode = draftButtons.find(node => node.type === 'MD.button' && node.options?.data === command);

    assert.ok(buttonNode?.type === 'MD.button' && buttonNode.options?.autoEnter === false, format);
  }
  const tradePreview = await read('ticket-buyer', `${draftBuy} 1 10`, /共锁 10 灵晶/);
  await read('ticket-buyer', button(tradePreview, /^\/商会 确认 r1_/), /股份委托已受理/);
  const locked = await read('ticket-buyer', fillOrder, /已锁 10 灵晶/);

  assert.match(locked.text, /可用灵晶 50/);
  assert.ok(!locked.commands.includes(draftBuy));
  const cancelQuote = await read('ticket-buyer', button(locked, /^\/商会 撤单 1 2$/), /解锁 10 灵晶/);
  const cancelled = await read('ticket-buyer', button(cancelQuote, /^\/商会 确认 r1_/), /委托已撤回/);
  const reopened = await read('ticket-buyer', button(cancelled, /^\/商会 填委托 1 2$/), /可用灵晶 60/);

  assert.ok(reopened.commands.includes(draftBuy));
  assert.ok(!reopened.commands.includes(draftSell));


  const directory = await read('directory-reader', '/证券所', /股份停盘/, { group: true });

  assert.match(directory.text, /退市办理中/);
  assert.ok(directory.commands.includes('/证券所 13'));
  assert.doesNotMatch(directory.text, /外区挂牌/);
  const directoryPage2 = await read('directory-reader', button(directory, /^\/证券所 第2页$/), /商会9/, { group: true });
  const directoryPage3 = await read('directory-reader', button(directoryPage2, /^\/证券所 第3页$/), /商会5/, { group: true });
  const olderGuilds = await read('directory-reader', button(directoryPage3, /^\/证券所 第4页$/), /商会1/, { group: true });

  assert.ok(olderGuilds.commands.includes('/证券所 1'));
  const liveQuote = await read('depth-reader', '/证券所 1', /有效挂单 6 笔，共 12 股/, { group: true });
  const orderBook = await read('depth-reader', button(liveQuote, /^\/证券所 1 1$/), /12 灵晶／股挂 8 股 · 7 灵晶／股挂 1 股 · 6 灵晶／股挂 1 股/, { group: true });

  assert.match(orderBook.text, /卖方.*1 笔，共 5 股/);
  assert.doesNotMatch(orderBook.text, /25 灵晶|盘口买家/);


  const cycleInput = (actor: CycleActor, action: string) => {
    const entry = wire.find(row => row.actor === actor && row.args.action === action);

    assert.ok(entry, `missing full-cycle response for ${actor} ${action}`);

    return entry.args;
  };
  const cycleConfirm = async (actor: CycleActor, command: string, receipt: RegExp, preview = /\S/) => {
    const prepared = await read(actor, command, preview);

    return read(actor, button(prepared, /^\/商会 确认 r1_/), receipt);
  };

  await read('cycle-clerk', '/商会 创办', /还差：500 灵晶/);
  const founded = await cycleConfirm('cycle-owner', '/商会 创办 青禾丹房', /500 灵晶已入公账，持股 100 股/);
  const launch = button(founded, /^\/商会 公告 .* 开张$/);
  const cycleGuild = Number(launch.split(' ')[2]);

  assert.ok(Number.isSafeInteger(cycleGuild));
  await read('cycle-investor', launch, /正常营业/, { group: true });
  const employee = cycleInput('cycle-owner', 'invite-role').objectId;

  await cycleConfirm('cycle-owner', `/商会 邀请岗位 ${cycleGuild} ${employee} 采购员 130`, /已发出岗位邀请/);
  await cycleConfirm('cycle-clerk', `/商会 接受岗位 ${cycleGuild}`, /已成为采购员/);

  const saleCycle = async (buyer: 'cycle-owner' | 'cycle-clerk', quantity: number, cost: number, price: number) => {
    const procurement = cycleInput(buyer, 'procure');
    const request = procurement.fundingIssueId
      ? `/商会 专项求购 ${cycleGuild} ${procurement.fundingIssueId} ${procurement.objectId} ${quantity} ${cost}`
      : `/商会 发布求购 ${cycleGuild} ${procurement.objectId} ${quantity} ${cost}`;

    await cycleConfirm(buyer, request, /公账已预留/);
    const order = cycleInput('cycle-supplier', 'supply').objectId;

    await cycleConfirm('cycle-supplier', `/商会 供货 ${cycleGuild} ${order} ${quantity}`, new RegExp(`实收 ${quantity * cost} 灵晶`));
    const lot = cycleInput('cycle-owner', 'open-lot').objectId;

    await cycleConfirm('cycle-owner', `/商会 放货 ${cycleGuild} ${lot} ${quantity} ${price}`, /放货完成/);
    await cycleConfirm('cycle-customer', `/商铺 购买 ${cycleGuild} ${lot} ${quantity}`, new RegExp(`实付 ${quantity * price} 灵晶`));
  };

  await saleCycle('cycle-clerk', 4, 30, 50);
  await cycleConfirm('cycle-owner', `/商会 结账 ${cycleGuild} 40 0`, /实付分红 40 灵晶/, /经营税：8 灵晶/);
  const firstPeriod = cycleInput('cycle-owner', 'dividends').objectId;

  await read('cycle-owner', `/商会 分红 ${cycleGuild} ${firstPeriod}`, /登记 100 股 · 实收 40 灵晶/);
  await cycleConfirm('cycle-owner', `/商会 挂牌 ${cycleGuild}`, /挂牌已生效/);
  const issueTarget = cycleInput('cycle-owner', 'propose-issue').objectId;

  await cycleConfirm('cycle-owner', `/商会 提议发行 ${cycleGuild} 20 5 20 采购 ${issueTarget}`, /发行/);
  const cycleIssue = cycleInput('cycle-owner', 'vote-issue').objectId;

  await cycleConfirm('cycle-owner', `/商会 表决发行 ${cycleGuild} ${cycleIssue} 同意`, /同意/);
  await cycleConfirm('cycle-owner', `/商会 结案表决 ${cycleGuild} ${cycleIssue}`, /认购/);
  await cycleConfirm('cycle-investor', `/商会 认购 ${cycleGuild} ${cycleIssue} 20`, /锁定 100 灵晶/);
  const fundedCycle = await read('cycle-investor', `/商会 公告 ${cycleGuild} 发行 ${cycleIssue}`, /公账实收：100 灵晶/, { group: true });

  await saleCycle('cycle-owner', 2, 45, 20);
  const cycleLoss = await cycleConfirm('cycle-owner', `/商会 结账 ${cycleGuild} 0 0`, /结转亏损 50/, /经营税：0 灵晶/);

  await read('cycle-investor', `/商会 商报 ${cycleGuild}`, /本期税前盈亏 -50/, { group: true });
  const cycleClosing = await read('cycle-investor', button(cycleLoss, /^\/商会 公告 .* 结账 /), /累计亏损 50 · 分红 0 灵晶/, { group: true });

  await read('cycle-investor', button(cycleClosing, /^\/商会 分红 /), /登记 20 股 · 实收 0 灵晶/);
  await read('cycle-investor', button(fundedCycle, /^\/商会 用款 /), /已支付 90，可用 10/, { group: true });

  await cycleConfirm('cycle-owner', `/商会 开市 ${cycleGuild}`, /窗口已开放/);
  const saleRound = cycleInput('cycle-investor', 'trade-order').objectId;

  await cycleConfirm('cycle-investor', `/商会 卖股 ${cycleGuild} ${saleRound} 4 8`, /股份委托已受理/);
  await cycleConfirm('cycle-customer', `/商会 买股 ${cycleGuild} ${saleRound} 4 10`, /股份委托已受理/);
  await read('cycle-investor', `/商会 委托 ${cycleGuild} ${saleRound}`, /成交 4 股，到账 32 灵晶/);
  await cycleConfirm('cycle-owner', `/商会 开市 ${cycleGuild}`, /窗口已开放/);
  const exitRound = cycleInput('cycle-investor', 'trade-order').objectId;

  await cycleConfirm('cycle-investor', `/商会 卖股 ${cycleGuild} ${exitRound} 4 8`, /股份委托已受理/);
  await read('cycle-investor', `/商会 委托 ${cycleGuild} ${exitRound}`, /成交 0 股，到账 0 灵晶，余 4 股已解锁/);

  await cycleConfirm('cycle-owner', `/商会 提议处置 ${cycleGuild} 结业`, /议案已登记/);
  const cycleResolution = cycleInput('cycle-owner', 'vote-resolution').objectId;

  await cycleConfirm('cycle-owner', `/商会 表决处置 ${cycleGuild} ${cycleResolution} 同意`, /同意/);
  await cycleConfirm('cycle-owner', `/商会 结案处置 ${cycleGuild} ${cycleResolution}`, /进入结业处置/);
  const cycleLiquidated = await cycleConfirm('cycle-owner', `/商会 结业清算 ${cycleGuild} ${cycleResolution}`, /共分配 582 灵晶/);
  const cycleFinalNotice = await read('cycle-investor', button(cycleLiquidated, /^\/商会 公告 .* 结业 /), /股份已注销/, { group: true });

  await read('cycle-investor', button(cycleFinalNotice, /^\/商会 清算回执 /), /本人实收 78 灵晶，原登记 16 股已注销/);

  const formationCommand = (actor: FormationActor, action: string) => {
    const entry = wire.find(row => row.actor === actor && row.args.action === action);

    assert.ok(entry, `missing formation fixture ${actor} ${action}`);
    return entry.args;
  };
  const fundFormation = async (actor: FormationActor, command: string, preview: RegExp, receipt: RegExp) => {
    const prepared = await read(actor, command, preview);

    return read(actor, button(prepared, /^\/商会 确认 r1_/), receipt);
  };

  await read('formation-owner', '/商会 创办', /共 3000000 灵晶/, { group: false });
  await read('formation-owner', '/商会 预约 1500000', /请私聊/, { group: true, local: true });
  await fundFormation('formation-owner', '/商会 预约 1500000', /托管 1500000 灵晶/, /1500000\/3000000/);
  const invitation = formationCommand('formation-owner', 'formation-invite');

  await fundFormation('formation-owner', `/商会 邀请入伙 ${invitation.objectId} ${invitation.guildId}`, /由对方自行确认/, /已邀请/);
  const secondInvitation = formationCommand('formation-owner', 'formation-invite');

  await fundFormation('formation-owner', `/商会 邀请入伙 ${secondInvitation.objectId} ${secondInvitation.guildId}`, /由对方自行确认/, /已邀请/);
  await read('formation-third', '/商会 我的筹备', /待系统分配商号/);
  const formationID = invitation.objectId;

  await fundFormation('formation-partner', `/商会 入伙 ${formationID} 1000000`, /托管 1000000 灵晶/, /2500000\/3000000/);
  await read('formation-partner', `/商会 入伙 ${formationID} 500000`, /1 至 200000 灵晶/);
  await fundFormation('formation-third', `/商会 入伙 ${formationID} 400000`, /托管 400000 灵晶/, /2900000\/3000000/);
  await fundFormation('formation-partner', `/商会 入伙 ${formationID} 100000`, /托管 100000 灵晶/, /公账到账 3000000 灵晶/);
  const expiredFormation = formationCommand('formation-third', 'formation-view').objectId;

  await read('formation-third', `/商会 筹备 ${expiredFormation}`, /累计退回 700000 灵晶/);

});
