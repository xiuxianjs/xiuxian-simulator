import { record } from '../../src/api/schemas/ranking-values';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { createMarkdownText } from '../../node_modules/@alemonjs/qq-bot/lib/format.js';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('QQ 珍宝楼灵宠上架、选购和撤单沿用实名例及确认引用', async t => {
  const sellerRef = `r1_${'z'.repeat(13)}_sm_${'a'.repeat(13)}_${'f'.repeat(24)}`;
  const buyerRef = `r1_${'z'.repeat(13)}_m_${'a'.repeat(13)}_${'e'.repeat(24)}`;
  const now = Date.now();
  const date = (seconds: number) => new Date(now + seconds * 1000).toISOString();
  const pet = { species: 'chiwenhu', realmLevel: 16, realmName: '金丹初期', cultivation: 121, bloodline: 5, godRank: 3, naturalTalent: { primary: 'magicAttack', secondary: 'life', primaryPercent: 7, secondaryPercent: 4, generalPercent: 2 }, ancestral: true, expiresAt: date(3600) };
  const row = {
    listingId: 41, sellerUserId: 2, sellerName: '道友', itemCategory: 'spirit_pet', itemCategoryLabel: '灵宠', itemType: 'spirit_pet',
    itemSubtype: null, templateItemId: null, itemName: '返祖赤纹狐', quantity: 1, unitPriceAmount: 100, currencyCode: 'SPIRIT_CRYSTAL',
    currencyName: '灵晶', canPurchase: true, purchaseUnavailableReason: null, upgradeHint: '', attributeAvailable: false, attributes: null,
    attributeView: null, createdAt: date(-60), expiresAt: date(3600), spiritPet: pet
  };
  const { app, requests } = await gameFixture(t, request => {
    const operation = request.path.split('/').at(-1);
    switch (operation) {
      case 'spirit-pet.market-sellable':
        return businessEnvelope(request.bid, { page: 1, pages: 1, total: 1, pets: [{ id: 17, displayName: '返祖赤纹狐', state: 'pasture', remainingSeconds: 3600 }] });
      case 'spirit-pet.market-listing-preview':
        return businessEnvelope(request.bid, {
          petId: 17, itemName: '返祖赤纹狐', pet, price: 100, fee: 5, net: 95, fromPasture: true,
          listingEndsAt: date(3600), confirmBy: date(300), confirmationRef: sellerRef
        });
      case 'spirit-pet.market-listing-confirm':
        return businessEnvelope(request.bid, { listingId: 41, itemName: '返祖赤纹狐', feeAmount: 5, lockedUntil: date(180), message: '灵宠上架成功，已进入公示期' });
      case 'market.browse':
        return businessEnvelope(request.bid, {
          view: 'browse', spiritsCrystal: 1000, quota: { dailyLimit: 1000, dailyUsed: 0, remaining: 1000 },
          items: [row], pagination: { currentPage: 1, totalPages: 1, total: 1 }
        });
      case 'market.purchase':
        if (record(request.body.arguments).reference) {
          return businessEnvelope(request.bid, { reference: buyerRef, result: { listingId: 41, spiritPetId: 17, itemName: '返祖赤纹狐', totalPrice: 100, message: '灵宠已成交，已收入储物袋' } });
        }

        return businessEnvelope(request.bid, { reference: buyerRef, preview: {
          listingId: 41, itemName: '返祖赤纹狐', quantity: 1, totalPrice: 100, currencyName: '灵晶', overpriceWarning: '', shouldConfirm: true,
          spiritPet: pet, shortPetLife: true, petCanFight: false, listingEndsAt: date(3600)
        } });
      case 'market.cancel':
        return businessEnvelope(request.bid, { receipt: { listingId: 42, quantity: 1, itemName: '返祖赤纹狐', message: '灵宠已下架', feeAmount: 5, spiritPetId: 17 } });
      default:
        throw new Error(`unexpected operation ${operation}`);
    }
  });
  await app.mount({ responseRouter: router });
  const dispatch = async (text: string, group = false) => {
    const event = { text, platform: 'qq-bot' };
    const run = await app.dispatch(group ? app.events.groupMessage(event) : app.events.privateMessage(event));
    assert.deepEqual(run.errors, []);
    assert.equal(run.messages.length, 1);
    const reply = run.messages[0];

    assert.equal(run.actions[reply.actionIndex].results?.[0].code, ResultCode.Ok);
    return reply;
  };

  const candidates = await dispatch('/交易上架 灵宠');
  assert.ok(candidates.commands.includes('/珍宝楼 筛选 灵宠'));
  assert.ok(!candidates.commands.includes('/灵宠山'));
  assert.equal(requests.at(-1)?.storagePage, 'v1');
  assert.deepEqual(requests.at(-1)?.body.arguments, { page: 1 });
  assert.match(candidates.text, /返祖赤纹狐.*#17/);
  const sell = await dispatch('/交易上架 灵宠 17 100');
  assert.equal(requests.at(-1)?.storagePage, undefined);
  assert.match(sell.text, /成交净得 95 灵晶/);
  assert.match(sell.text, /上架后移出灵宠山/);
  assert.doesNotMatch(sell.text, /取消出战/);
  assert.doesNotMatch(sell.text, /主偏|⚠️ 预扣手续费/);
  const confirmSell = sell.commands.find(command => command === `/确认灵宠上架 ${sellerRef}`);
  assert.ok(confirmSell && [...confirmSell].length <= 80);
  assert.match((await dispatch(confirmSell)).text, /挂单：返祖赤纹狐 #41/);

  const list = await dispatch('/珍宝楼 筛选 灵宠');
  assert.match(list.text, /金丹初期[\s\S]+先天血脉：神[\s\S]+售价：100 灵晶/);
  assert.doesNotMatch(list.text, /修为 121|主偏|×1/);
  assert.equal(record(requests.find(request => request.path.endsWith('market.browse'))?.body.arguments).categoryType, 'spirit_pet');
  const buy = list.commands.find(command => command === '/选购 41');
  assert.ok(buy);
  const preview = await dispatch(buy, true);
  assert.match(preview.text, /少于 24 小时/);
  assert.match(preview.text, /修为 121[\s\S]+主偏：法攻 \+7%/);
  assert.doesNotMatch(preview.text, /⚠️ 实付/);
  assert.match(preview.text, /主角需达到金丹初期/);
  const confirmBuy = preview.commands.find(command => command === `/确认选购 ${buyerRef}`);
  assert.ok(confirmBuy && [...confirmBuy].length <= 80);
  const markdown = preview.nodes.flatMap(node => node.type === 'Markdown' ? [createMarkdownText(node.value, 'group')] : []).join('\n');
  const actionRow = markdown.split('\n').find(line => line.includes(encodeURIComponent(confirmBuy)));
  assert.ok(actionRow && !actionRow.trimStart().startsWith('>'), '确认购买应在正文页脚');
  assert.ok(actionRow.includes(encodeURIComponent(`/取消灵宠预览 ${buyerRef}`)), '确认和取消应放在同一行');

  const beforeInvalid = requests.length;
  const expiredExit = await dispatch(`/取消灵宠预览 ${buyerRef.slice(0, -1)}`);
  assert.ok(expiredExit.commands.includes('/珍宝楼 筛选 灵宠'));
  assert.match((await dispatch('/确认选购 41 1')).text, /购买确认编号无效/);
  assert.equal(requests.length, beforeInvalid);
  const bought = await dispatch(confirmBuy);
  assert.ok(bought.commands.includes('/灵宠详情 17'));
  assert.ok(bought.commands.includes('/灵宠山 新增 灵宠 17'));
  assert.deepEqual(requests.at(-1)?.body.arguments, { reference: buyerRef });

  const cancelled = await dispatch('/交易下架 确认 r1_1_mc_1_aaaaaaaaaaaaaaaaaaaaaaaa');
  assert.match(cancelled.text, /已下架/);
  assert.ok(cancelled.commands.includes('/我的灵宠'));
  assert.ok(cancelled.commands.includes('/灵宠详情 17'));
});

test('出战中的灵宠不可上架：服务端拒绝气泡带取消出战与返回上架入口', async t => {
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.market-sellable':
        return businessEnvelope(request.bid, { page: 1, pages: 1, total: 0, pets: [] });
      case 'spirit-pet.market-listing-preview':
      case 'spirit-pet.market-listing-confirm':
        return businessEnvelope(request.bid, undefined, [{
          title: '灵宠上架', heading: '', text: '这只灵宠正在出战，需先取消出战后上架', advice: [],
          buttons: [{ label: '取消出战', command: '/灵宠出战 取消' }, { label: '返回灵宠上架', command: '/交易上架 灵宠' }]
        }]);
      default:
        throw new Error(`unexpected operation ${request.path}`);
    }
  });
  await app.mount({ responseRouter: router });
  const dispatch = async (text: string) => {
    const run = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(run.errors, []);
    assert.equal(run.messages.length, 1);
    const reply = run.messages[0];

    assert.equal(run.actions[reply.actionIndex].results?.[0].code, ResultCode.Ok);
    return reply;
  };

  const empty = await dispatch('/交易上架 灵宠');
  assert.match(empty.text, /条件：灵宠存活、未交易托管、未锁定、未出战，剩余寿命超过 3 分钟/);

  const deployed = await dispatch('/交易上架 灵宠 17 100');
  assert.deepEqual(requests.at(-1)?.body.arguments, { petId: 17, price: 100 });
  assert.match(deployed.text, /灵宠上架[\s\S]*这只灵宠正在出战，需先取消出战后上架/);
  // 服务端「返回灵宠上架」已覆盖 /交易上架 灵宠，页脚不得重复追加同一指令。
  assert.deepEqual(deployed.commands, ['/灵宠出战 取消', '/交易上架 灵宠', '/我的上架']);
  assert.ok(!deployed.commands.some(command => command.startsWith('/确认灵宠上架')));

  const confirmRef = `r1_${'z'.repeat(13)}_sm_${'a'.repeat(13)}_${'f'.repeat(24)}`;
  const confirmed = await dispatch(`/确认灵宠上架 ${confirmRef}`);
  assert.deepEqual(requests.at(-1)?.body.arguments, { confirmationRef: confirmRef });
  assert.match(confirmed.text, /这只灵宠正在出战，需先取消出战后上架/);
  assert.deepEqual(confirmed.commands, ['/灵宠出战 取消', '/交易上架 灵宠', '/我的上架']);
});
