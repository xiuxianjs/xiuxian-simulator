import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import buy from '../../src/response/market/confirmBuy/res';
import sell from '../../src/response/market/sell/res';
import cancel from '../../src/response/market/cancel/res';
import credibility from '../../src/response/market/credibility/res';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });

const cases = [
  { handler: buy, command: '/选购 2 3 确认', reason: '今日购买额度不足', expected: '/珍宝楼', text: '补灵晶不能增加今日额度' },
  { handler: buy, command: '/选购 2 3 确认', reason: '灵晶不足，需要300，当前100', expected: '/我的信息', text: '不能用灵石余额代替灵晶' },
  { handler: buy, command: '/选购 2', reason: '商品仍在公示期', expected: '/珍宝楼', text: '不能绕过公示期' },
  { handler: buy, command: '/选购 2', reason: '挂单不可用', expected: '/珍宝楼', text: '重新核对现有数量与价格' },
  { handler: buy, command: '/选购 2 3', reason: '库存不足', expected: '/珍宝楼', text: '不沿用旧确认盲目重试' },
  { handler: buy, command: '/选购 2', reason: '不能购买自己的挂单', expected: '/我的上架', text: '自己的挂单不能买回' },
  { handler: buy, command: '/选购 2', reason: '该物品没有可购买的挂单', expected: '/珍宝楼', text: '挂单状态可能已变化' },
  { handler: buy, command: '/选购 2', reason: '挂单资产不存在或状态已变化', expected: '/珍宝楼', text: '不让买家补充自己的背包代替卖家资产' },
  { handler: buy, command: '/选购', reason: '参数错误：/选购 上架ID [数量]', expected: '/珍宝楼', text: '不直接使用示例编号交易' },
  { handler: sell, command: '/交易上架 道具 丹药 2 1 100', reason: '灵晶不足，无法支付上架手续费', expected: '/我的信息', text: '不把售出后收益当作已可支付' },
  { handler: sell, command: '/交易上架 道具 丹药 2 1 100', reason: '上架中的物品最多5个，请先下架部分物品', expected: '/我的上架', text: '不自动撤单腾位' },
  { handler: sell, command: '/交易上架 道具 丹药 2 1 100', reason: '物品被锁定或数量不足', expected: '/储物袋', text: '解锁不保证可交易' },
  { handler: sell, command: '/交易上架 道具 丹药 2 1 100', reason: '物品不可交易', expected: '/交易上架', text: '交易许可' },
  { handler: sell, command: '/交易上架 装备 2 100', reason: '装备不可交易', expected: '/储物袋', text: '装备/学习/锁定状态' },
  { handler: sell, command: '/交易上架 功法 2 100', reason: '功法不可交易', expected: '/储物袋', text: '解锁不保证可交易' },
  { handler: sell, command: '/交易上架 天工 2 100', reason: '天工工具不可交易', expected: '/交易上架', text: '有效背包记录' },
  { handler: sell, command: '/交易上架 本命 2 100', reason: '本命物不可交易', expected: '/储物袋', text: '是否卸下或解锁由你决定' },
  { handler: sell, command: '/交易上架 道具 丹药 2 1 100', reason: '物品分类不匹配', expected: '/交易上架', text: '模板编号与本人实例编号不能混用' },
  { handler: sell, command: '/交易上架 道具 丹药 2 1 100', reason: '信誉分未达标，不可上架稀有道具', expected: '/信誉分', text: '不承诺充值或反复成交' },
  { handler: sell, command: '/交易上架 道具 丹药 2 1 100', reason: '单价须在 90~180 灵晶之间', expected: '/交易上架', text: '不自动替你修改价格' },
  { handler: sell, command: '/交易上架 装备 2 100', reason: '独立资产仅支持单件', expected: '/交易上架', text: '独立资产按单件处理' },
  { handler: sell, command: '/交易上架 道具 丹药 2 1 100', reason: '当前平台消息缺少唯一标识，无法安全提交写操作', expected: '/我的交易记录', text: '不重复确认' },
  { handler: cancel, command: '/交易下架 2', reason: '上架锁定中，请在60秒后再试', expected: '/我的上架', text: '按原提示的剩余秒数' },
  { handler: cancel, command: '/交易下架 2', reason: '只能下架自己的物品', expected: '/我的上架', text: '下架仅能操作自己的物品' },
  { handler: cancel, command: '/交易下架 2', reason: '该上架已下架或已售罄', expected: '/我的交易记录', text: '不把缺少旧挂单当作物品丢失' },
  { handler: cancel, command: '/交易下架 2', reason: '上架不存在或已删除', expected: '/我的上架', text: '保留原回执' },
  { handler: cancel, command: '/交易下架 2', reason: '挂单资产不存在或状态已变化', expected: '/我的交易记录', text: '结合本人挂单与原下架回执' }
];
for (const entry of cases) for (const isPrivate of [false, true]) for (const mode of ['http', 'feedback']) {
  test(`${entry.command} private=${isPrivate} ${mode} ${entry.reason}`, async t => {
    const { app, requests } = await gameFixture(t, request => mode === 'http'
      ? { code: 'CONFLICT', message: entry.reason }
      : businessEnvelope(request.bid, undefined, [{ title: '珍宝楼', heading: '', text: entry.reason, buttons: [], advice: [] }]),
    mode === 'http' ? 409 : 200);
    const event = isPrivate
      ? app.events.privateMessage({ text: entry.command, platform: 'qq-bot' })
      : app.events.groupMessage({ text: entry.command, platform: 'qq-bot' });
    const result = await app.runHandler(entry.handler, event);
    assert.equal(requests.length, 1);
    assert.ok(requests[0].idempotencyKey);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    const view = inspectMessage(message.nodes);
    assert.ok(view.text.includes(entry.reason));
    if (entry.handler === sell || entry.handler === cancel) {
      assert.ok(view.commands.includes('/珍宝楼') && view.commands.includes('/我的上架'));
      assert.deepEqual(view.commands.slice(-5), ['/我','/属性面板','/查看主线','/我的活动','/商店']);
    }
    if(entry.handler===buy){
      assert.ok(view.commands.includes("/我的交易记录"));
      assert.ok(view.commands.includes("/珍宝楼"));
      assert.deepEqual(view.commands.slice(-5),["/我","/属性面板","/查看主线","/我的活动","/商店"]);
    }
    assert.ok(view.text.includes(entry.text), view.text);
    assert.ok(view.commands.includes(entry.expected));
    assert.ok(!view.commands.some(command => /^\/(?:选购|交易下架)(?:\s|$)|^\/交易上架\s.*\s\d+/.test(command)));
    assert.equal(message.target?.targetId, isPrivate ? event.UserId : event.ChannelId);
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  });
}

for (const text of [
  '购买成功：获得2个，消耗200灵晶（目标3个，实际购得2个，缺货1个）',
  '购买成功：获得0个，消耗0灵晶；系统收回2个低价挂单物品'
]) for (const isPrivate of [false, true]) {
  test(`成功回执的部分购买或系统回收不触发补买 private=${isPrivate} ${text}`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, { message: text }));
    const event = isPrivate
      ? app.events.privateMessage({ text: '/选购 2 3 确认', platform: 'qq-bot' })
      : app.events.groupMessage({ text: '/选购 2 3 确认', platform: 'qq-bot' });
    const result = await app.runHandler(buy, event);
    assert.equal(requests.length, 1);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    const view = inspectMessage(message.nodes);
    assert.ok(view.text.includes(text));
    assert.ok(view.text.includes('不自动补买剩余数量'));
    assert.ok(view.commands.includes('/我的交易记录'));
    assert.ok(view.commands.includes('/珍宝楼'));
    assert.ok(!view.commands.some(command => command.startsWith('/选购 ')));
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  });
}

for (const text of ['市场服务未启用', '市场上架规则加载失败，请稍后再试', '选购响应不完整']) {
  test(`市场服务异常保留原因不猜余额：${text}`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, undefined, [{
      title: '珍宝楼', heading: '', text, buttons: [], advice: []
    }]));
    const result = await app.runHandler(buy, app.events.privateMessage({ text: '/选购 2', platform: 'qq-bot' }));
    assert.equal(requests.length, 1);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    const view = inspectMessage(message.nodes);
    assert.ok(view.text.includes(text));
    assert.ok(!view.text.includes('建议：'));
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  });
}

for (const limit of [3, 5]) for (const isPrivate of [false, true]) {
  test(`信誉气泡使用服务端免扣分撤单额度 ${limit} private=${isPrivate}`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
      baseScore: 100, vipBonus: 0, monthCardBonus: 0, activityScore: 0,
      totalScore: 100, threshold: 60, dailyFreeCancelLimit: limit, maxScore: 200,
      isAboveThreshold: true, progressBar: '[■■■■■□□□□□] 50%', statusText: '信誉良好'
    }));
    const event = isPrivate
      ? app.events.privateMessage({ text: '/信誉分', platform: 'qq-bot' })
      : app.events.groupMessage({ text: '/信誉分', platform: 'qq-bot' });
    const result = await app.runHandler(credibility, event);
    assert.equal(requests.length, 1);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    const view = inspectMessage(message.nodes);
    assert.deepEqual(requests[0].body.arguments, { projection: 'bubble' });
    assert.ok(view.commands.includes('/信誉分') && view.commands.includes('/珍宝楼'));
    assert.deepEqual(view.commands.slice(-5), ['/我','/属性面板','/查看主线','/我的活动','/商店']);
    assert.ok(view.text.includes(`每日免信誉扣分撤单：${limit} 次`));
    assert.ok(!view.text.includes('每日免费撤单'));
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  });
}

for (const isPrivate of [false, true]) {
  test(`无估值上架不提供虚构参考价按钮 private=${isPrivate}`, async t => {
    const { app } = await gameFixture(t, request => businessEnvelope(request.bid, {
      mode: 'start',
      range: { minPrice: 1, maxPrice: 99999999, referencePrice: 0, source: 'fallback', templateItemId: 1, maxListingQuantity: 99, fixedQuantity: true, credibilityReady: true }
    }));
    const event = isPrivate
      ? app.events.privateMessage({ text: '/交易上架 本命 2', platform: 'qq-bot' })
      : app.events.groupMessage({ text: '/交易上架 本命 2', platform: 'qq-bot' });
    const result = await app.runHandler(sell, event);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(message.nodes);
    assert.ok(view.text.includes('暂无可靠参考价'), view.text);
    assert.ok(!view.commands.some(command => /\s(?:0|50000000)$/.test(command)));
  });
}

test('上架单页缩页或失败保留分类，点回去仍然只查列表', async t => {
  let broken = false;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, broken ? {} : {
    mode: 'list', items: [], total: 2, currentPage: 3, totalPages: 1, pageSize: 5
  }));
  const send = async (text: string) => {
    const result = await app.runHandler(sell, app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    return inspectMessage(result.messages[0].nodes);
  };
  for (const category of ['装备', '道具 丹药']) {
    broken = false;
    const stale = await send(`/交易上架 ${category}3`);
    const last = stale.commands.find(item => item === `/交易上架 ${category}1`);
    assert.ok(last);
    broken = true;
    const failed = await send(last);
    assert.ok(failed.commands.includes(last));
    assert.ok(failed.commands.includes('/交易上架'));
  }
  assert.deepEqual(requests.map(request => {
    const args = request.body.arguments as { mode: string; page: string };
    return [args.mode, args.page];
  }), [['list', '3'], ['list', '1'], ['list', '3'], ['list', '1']]);
});

test('上架提交后缺失编号、空回执或错格式只允许核对，不展示伪成功', async t => {
  const range = { minPrice: 1, maxPrice: 99999999, referencePrice: 0, source: 'fallback', templateItemId: 1, maxListingQuantity: 1, fixedQuantity: true, credibilityReady: true };
  let data: unknown;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
  for (data of [{}, { mode: 'start', range, message: '已上架' }, { mode: 'start', range, message: '', listingId: 12 }]) {
    const text = '/交易上架 装备 2 100';
    const result = await app.runHandler(sell, app.events.privateMessage({ text, platform: 'qq-bot' }));
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, /上架结果待核对/);
    assert.doesNotMatch(view.text, /已上架|上架ID/);
    assert.ok(view.commands.includes('/我的上架') && view.commands.includes('/我的交易记录'));
    assert.ok(!view.commands.includes(text));
  }
  assert.equal(requests.length, 3);
});

test('普通上架预览与确认只提交原报价，保留取消和底栏',async t=>{
 const reference='r1_1_ml_1_'+'a'.repeat(24);
 const sale={name:'培元丹',id:3,category:'item',available:5,quantity:2,unitPrice:20,total:40,fee:2,slots:1,limit:5};
 const range={minPrice:10,maxPrice:50,referencePrice:20,source:'median',credibilityReady:true,templateItemId:2,maxListingQuantity:99,fixedQuantity:false};
 const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,r.body.arguments && (r.body.arguments as {reference?:string}).reference
 ?{mode:'sale-confirm',sale,listingId:10,message:'上架成功'}:{mode:'start',range,sale,reference}));
 const run=async(text:string)=>inspectMessage((await app.runHandler(sell,app.events.privateMessage({text,platform:'qq-bot'}))).messages[0].nodes);
 const preview=await run('/交易上架 道具 丹药 3 2 20');
 assert.ok(preview.text.includes('可上架数量：5'),preview.text);
 assert.ok(preview.text.includes('单价范围：10～50 灵晶'));
 assert.ok(preview.text.includes('手续费：2 灵晶'));
 assert.ok(preview.commands.includes('/珍宝楼'));
 const cmd=preview.commands.find(c=>c.endsWith(reference));
 assert.ok(cmd && [...cmd].length<=80);
 const receipt=await run(cmd);
 assert.ok(receipt.text.includes('上架ID：10'));
 assert.ok(receipt.commands.includes('/我的上架'));
 assert.deepEqual(receipt.commands.slice(-5),['/我','/属性面板','/查看主线','/我的活动','/商店']);
 assert.deepEqual(requests[1].body.arguments,{mode:'sale-confirm',reference});
});

test('下架确认只提交本人报价，部分成交按服务端退款，回执丢失时只核对', async t => {
  const reference = 'r1_1_mc_1_' + 'a'.repeat(24);
  const preview = { listingId: 42, name: '玄铁', quantity: 3, unitPrice: 20, currency: '灵晶', fee: 5, refund: 3, category: 'item' };
  let data: unknown = { preview, reference };
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  const run = async (text: string) => inspectMessage((await app.runHandler(cancel, app.events.privateMessage({ text, platform: 'qq-bot' }))).messages[0].nodes);
  const page = await run('/交易下架 42');
  assert.deepEqual(requests[0].body.arguments, { listingId: 42, referencePreview: true });
  assert.match(page.text, /返还手续费：3 灵晶/);
  assert.ok(page.commands.includes('/我的上架') && page.commands.includes('/我的交易记录'));
  const command = page.commands.find(c => c.endsWith(reference));
  assert.ok(command && [...command].length <= 80);
  data = { receipt: { listingId: 42, itemName: '玄铁', quantity: 3, message: '下架成功', feeAmount: 3 } };
  const receipt = await run(command);
  assert.deepEqual(requests[1].body.arguments, { reference });
  assert.match(receipt.text, /手续费已返还：3 灵晶/);
  data = {};
  const pending = await run(command);
  assert.match(pending.text, /结果待核对/);
  assert.ok(pending.commands.includes('/我的交易记录'));
  assert.ok(!pending.commands.includes(command));
});

test('信誉页区分未达标、无变动记录、计数异常和加载失败', async t => {
  const facts = { baseScore: 50, vipBonus: 0, monthCardBonus: 5, activityScore: 2, totalScore: 57, threshold: 60,
    dailyFreeCancelLimit: 5, maxScore: 200, isAboveThreshold: false, progressBar: '', statusText: '信誉不足',
    gap: 3, rareGradeLevel: 5, cancelPenalty: 3, used: 6, remaining: 0, hasHistory: false };
  let data: unknown = facts;
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  const run = async () => inspectMessage((await app.runHandler(credibility, app.events.privateMessage({ text: '/我的信誉', platform: 'qq-bot' }))).messages[0].nodes);
  const page = await run();
  assert.match(page.text, /还差3分/);
  assert.match(page.text, /暂无信誉变动记录/);
  assert.match(page.text, /已用：6 次\s+剩余：0 次/);
  assert.match(page.text, /超限后每次扣3分/);
  data = { ...facts, used: undefined, remaining: undefined, hasHistory: undefined };
  const partial = await run();
  assert.match(partial.text, /今日用量加载失败/);
  assert.doesNotMatch(partial.text, /暂无信誉变动记录/);
  data = {};
  const failed = await run();
  assert.match(failed.text, /状态：加载失败/);
  assert.ok(failed.commands.includes('/信誉分') && failed.commands.includes('/珍宝楼'));
});
