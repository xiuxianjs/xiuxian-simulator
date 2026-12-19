import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createResult, ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { ImageCache } from '../../src/utils/imageCdn';
import handler from '../../src/response/companion/gift/res';
import { parseGift } from '../../src/response/recharge/gift';
import { businessEnvelope, gameFixture } from './fixture';

after(async () => {
  await shutdownLogger();
});
const ref = 'r1_lflu_gf_abc_0123456789abcdef01234567';
const target = { kind: 'gift', name: '青竹', recipient: 1000005 };
const options = (names: string[]) => ({
  mode: 'OPTIONS',
  giftName: '',
  targetId: target.recipient,
  targets: null,
  mutation: null,
  options: {
    targetFound: true,
    targetId: target.recipient,
    targetName: target.name,
    gifts: names.map((name, index) => ({ itemId: index + 1, name, quantity: 3, intimacy: 5, isPremium: false })),
    dailyPremiumGiftUsed: 0,
    dailyPremiumGiftLimit: 1,
    weeklyIntimacyUsed: 10,
    weeklyIntimacyLimit: 100
  }
});
const quote = { ...target, product: '闭关卡', price: 990, days: 30, ref };

test('赠送特权只在私聊展示三种商品，确认原引用后显示原订单二维码', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  t.mock.method(ImageCache.prototype, 'getOrCreate', async () => 'https://offline.example.test/gift-pay.png');
  const orderNo = 'GF' + 'a'.repeat(32);
  const checkout = {
    order: { orderNo, uid: 1000005, giftSenderUid: 2, payAmount: 990, status: 'PENDING' },
    payUrl: 'https://example.test/payment',
    packageName: '闭关卡 · 赠给 #1000005'
  };
  const replies = [options(['同心花']), quote, { kind: 'checkout', checkout }];
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, replies.shift()));
  app.actions.on('mention.get', () => [createResult(ResultCode.Ok, 'No mentions', [])]);
  const run = async (text: string) => {
    const result = await app.runHandler(handler, app.events.privateMessage({ text, platform: 'qq-bot' }));
    return inspectMessage(result.messages[0].nodes);
  };
  const menu = await run('/赠送 1000005');
  assert.match(menu.text, /青竹 #1000005 · 接收人/);
  assert.ok(menu.commands.includes('/赠送 礼物 同心花 1000005'));
  assert.ok(menu.commands.includes('/赠送 丹药 筑基丹 1000005'));
  assert.doesNotMatch(menu.text, /普通礼物/);
  assert.equal(requests.length, 1);
  assert.ok(requests[0].path.endsWith('/companion.gift'));
  assert.deepEqual(requests[0].body.arguments, { firstParam: '1000005' });
  assert.ok(!menu.commands.includes('/我的订单'));
  for (const item of ['月卡', '闭关卡', '灵脉']) assert.ok(menu.commands.includes('/赠送 1000005 ' + item), JSON.stringify(menu));
  const preview = await run(menu.commands.find(x => x.endsWith(' 闭关卡'))!);
  assert.match(preview.text, /应付 ¥9\.90 ‹前往支付›\n‹重新选择›‹返回充值›/);
  assert.equal(preview.commands.length, 3);
  assert.match(preview.text, /30 天/);
  const confirm = preview.commands.find(x => x.startsWith('/赠送 确认 '))!;
  assert.equal(confirm, '/赠送 确认 ' + ref);
  assert.ok([...confirm].length <= 80);
  const pay = await run(confirm);
  assert.match(pay.text, /赠给 #1000005/);
  assert.match(pay.text, /扫码支付 · ¥9\.90/);
  assert.ok(!pay.text.includes(orderNo));
  assert.deepEqual(pay.commands, ['/查询充值订单 ' + orderNo, '/继续支付 ' + orderNo, '/我的订单', '/充值']);
  assert.equal(requests.length, 3);
  assert.deepEqual(
    requests.slice(1).map(r => r.body.arguments),
    ['/赠送 1000005 闭关卡', confirm].map(input => ({ input }))
  );
  assert.ok(requests.slice(1).every(r => r.body.messageText === (r.body.arguments as { input: string }).input));
  assert.ok(requests.slice(1).every(r => r.path.endsWith('/normal.payment-gift')));
});
test('群聊不发起特权赠送', async t => {
  const { app, requests } = await gameFixture(t, () => ({}));
  const result = await app.runHandler(handler, app.events.groupMessage({ text: '/赠送 1000005 月卡', platform: 'qq-bot' }));
  assert.equal(requests.length, 0);
  assert.match(inspectMessage(result.messages[0].nodes).text, /仅支持私聊/);
});
test('非法商品、截断确认和超长引用拒绝，80 字符完整保留', () => {
  assert.throws(() => parseGift({ ...quote, product: '道晶' }));
  assert.throws(() => parseGift({ ...quote, ref: ref.slice(0, -1) }));
  const long = ref.replace('lflu', 'a'.repeat(4 + 80 - [...('/赠送 确认 ' + ref)].length));
  assert.equal(parseGift({ ...quote, ref: long }).kind, 'gift');
  assert.throws(() => parseGift({ ...quote, ref: long + '0' }));
});

test('普通礼物可翻页，空背包仍能选择特权，群聊不出现特权', async t => {
  const replies = [options(['甲', '乙', '丙', '丁']), options(['甲', '乙', '丙', '丁']), options([]), options(['甲'])];
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, replies.shift()));
  app.actions.on('mention.get', () => [createResult(ResultCode.Ok, 'No mentions', [])]);
  const run = async (text: string, group = false) => {
    const event = { text, platform: 'qq-bot' };
    const result = await app.runHandler(handler, group ? app.events.groupMessage(event) : app.events.privateMessage(event));
    return inspectMessage(result.messages[0].nodes);
  };
  const first = await run('/赠送 1000005');
  const next = first.commands.find(c => c === '/赠送 1000005 第2页');
  assert.ok(next, JSON.stringify(first));
  const second = await run(next);
  assert.ok(second.commands.includes('/赠送 礼物 丁 1000005'));
  const empty = await run('/赠送 1000005');
  assert.ok(empty.commands.includes('/赠送 1000005 灵脉'));
  const group = await run('/赠送 1000005', true);
  assert.ok(group.commands.includes('/赠送 礼物 甲 1000005'));
  for(const label of ['装备','功法','本命物']) {
    assert.ok(group.commands.includes('/赠送 '+label+' 1000005'));
    assert.ok(empty.commands.includes('/赠送 '+label+' 1000005'));
  }
  assert.doesNotMatch(group.text, /月卡|闭关卡|灵脉/);
  assert.ok(requests.every(r => r.path.endsWith('/companion.gift')));
});

test('从私聊首屏直接送普通礼物，不经过充值接口', async t => {
  const result = {
    ...options([]),
    mode: 'GIFT',
    giftName: '同心花',
    options: null,
    mutation: {
      success: true,
      message: '已赠送同心花',
      giftName: '同心花',
      targetName: target.name,
      reply: '谢谢',
      intimacyGained: 5,
      tongxinGained: 0,
      premium: false
    }
  };
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, requests.length === 1 ? options(['同心花']) : result));
  app.actions.on('mention.get', () => [createResult(ResultCode.Ok, 'No mentions', [])]);
  const run = async (text: string) => {
    const response = await app.runHandler(handler, app.events.privateMessage({ text, platform: 'qq-bot' }));
    return inspectMessage(response.messages[0].nodes);
  };
  const first = await run('/赠送 1000005');
  const button = first.commands.find(s => s.startsWith('/赠送 礼物 '));
  assert.equal(button, '/赠送 礼物 同心花 1000005');
  const receipt = await run(button);
  assert.match(receipt.text, /已赠送同心花/);
  assert.equal(requests.length, 2);
  assert.ok(requests.every(r => r.path.endsWith('/companion.gift')));
  assert.deepEqual(requests[1].body.arguments, { firstParam: '1000005', secondParam: '同心花', category: '礼物', quantity: 1 });
});

test('道晶原件按编号预览，确认只提交原引用，截断不能送出', async t => {
  const reference = 'r1_2gosa7pa2gv_ag_mzabcdef_0123456789abcdef01234567';
  const asset = { category: '本命物', targetId: 1000005, targetName: '青竹', items: [{ id: 9007199254740991, name: '紫霄琴', detail: '法器 · 12级 · 洗涤3次' }] };
  const replies = [{ ...asset, page: 1, pages: 1 }, { ...asset, reference }, { ...asset, done: true }];
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, {
    mode: 'ASSET', targetId: asset.targetId, giftName: '', options: null, targets: null, mutation: null, asset: replies.shift()
  }));
  app.actions.on('mention.get', () => [createResult(ResultCode.Ok, 'No mentions', [])]);
  const run = async (text: string) => {
    const result = await app.runHandler(handler, app.events.privateMessage({ text, platform: 'qq-bot' }));
    return inspectMessage(result.messages[0].nodes);
  };
  const menu = await run('/赠送 本命物 1000005');
  const select = '/赠送 本命物 #9007199254740991 1000005';
  assert.ok(menu.commands.includes(select),menu.text);
  const preview = await run(select);
  assert.deepEqual(requests[1].body.arguments,{category:'本命物',firstParam:'1000005',secondParam:'#9007199254740991'});
  assert.match(preview.text,/青竹 #1000005/);
  assert.match(preview.text,/不可撤销.*绑定/);
  assert.ok(preview.commands.includes('/赠送'));
  const command = preview.commands.find(c => c.startsWith('/赠送 确认转赠 '))!;
  assert.equal(command,'/赠送 确认转赠 '+reference);
  assert.ok([...command].length <= 80 && Buffer.byteLength(command)>[...command].length);
  assert.match((await run(command.slice(0,-1))).text,/确认编号无效/);
  assert.equal(requests.length,2);
  assert.match((await run(command)).text,/赠送成功/);
  assert.deepEqual(requests[2].body.arguments,{reference});
});
