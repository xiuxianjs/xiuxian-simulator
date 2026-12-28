import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { ImageCache } from '../../src/utils/imageCdn';
import handler from '../../src/response/recharge/pay/res';
import { businessEnvelope, gameFixture } from './fixture';

after(async()=>{await shutdownLogger();});
const ref='r1_lflu_gx_abc_0123456789abcdef01234567';
{const funding=false;
 test(funding?'储值仅现金':'商品同价二选一',async t=>{
 const quote={Rewards:['道晶 ×60'],Name:funding?'创世结晶储值':'60道晶',Base:funding?3000:600,Due:funding?3000:540,BP:funding?10000:9000,Balance:3000,Cap:1600000,Held:0,Yuan:funding?30:0,Tiers:null};
 const {app}=await gameFixture(t,request=>businessEnvelope(request.bid,{kind:'genesis',quote,ref}));
 const result=await app.runHandler(handler,app.events.privateMessage({text:funding?'/创世结晶 充值 30':'/充值购买 101',platform:'qq-bot'}));
 const view=inspectMessage(result.messages[0].nodes);
 assert.doesNotMatch(view.text,/折|原价|优惠|节省|6\.00 元/);
 assert.match(view.text,funding?/30 元/:/5\.40 元/);
 assert.ok(view.commands.includes('/创世结晶 现金 '+ref));
 assert.match(view.text,/套餐奖励：道晶 ×60/);
 assert.ok(view.commands.includes('/充值') && view.commands.includes('/我的订单'));
 assert.deepEqual(view.commands.slice(-5),['/我','/属性面板','/查看主线','/我的活动','/商店']);
 assert.equal(view.commands.includes('/创世结晶 结晶 '+ref),!funding);
 });
}
test('现金待支付保留原报价奖励、用券和订单入口',async t=>{
 t.mock.timers.enable({apis:['setInterval']});
 t.mock.method(ImageCache.prototype,'getOrCreate',async()=>'https://offline.example.test/pay.png');
 const checkout={order:{orderNo:'GO123',payAmount:360,status:'PENDING'},payUrl:'https://example.test/pay',packageName:'60道晶',couponLine:'回归六折券',rewards:['道晶 ×60']};
 const {app}=await gameFixture(t,r=>businessEnvelope(r.bid,{kind:'checkout',checkout}));
 const result=await app.runHandler(handler,app.events.privateMessage({text:'/创世结晶 现金 '+ref,platform:'qq-bot'}));
 const view=inspectMessage(result.messages[0].nodes);
 assert.match(view.text,/套餐奖励：道晶 ×60/);
 assert.match(view.text,/实付金额：¥3.60/);
 assert.match(view.text,/回归六折券/);
 assert.ok(view.commands.includes('/查询充值订单 GO123') && view.commands.includes('/充值'));
 assert.deepEqual(view.commands.slice(-5),['/我','/属性面板','/查看主线','/我的活动','/商店']);
});

test('群聊不发起钱包操作',async t=>{
 const {app,requests}=await gameFixture(t,()=>({}));
 await app.runHandler(handler,app.events.groupMessage({text:'/创世结晶',platform:'qq-bot'}));
 assert.equal(requests.length,0);
});

test('钱包展示七档，不发起支付',async t=>{
 const tiers=[30,50,100,200,300,500,1000];
 const quote={Name:'',Due:0,Balance:0,Cap:1600000,Held:0,Yuan:0,Tiers:tiers};
 const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,{kind:'genesis',quote,ref:''}));
 const result=await app.runHandler(handler,app.events.privateMessage({text:'/我的钱包',platform:'qq-bot'}));
 const view=inspectMessage(result.messages[0].nodes);
 assert.ok(view.text.includes('‹我的优惠券›'));
 assert.doesNotMatch(view.text.replace('‹我的优惠券›',''),/折|原价|优惠|节省|6\.00 元/);
 assert.equal(requests.length,1);
 assert.deepEqual(view.commands.filter(x=>x.startsWith('/充值 创世结晶 ')),tiers.map(x=>'/充值 创世结晶 '+x));
});
test('创世结晶直接下单并发送同一订单的链接和图片',async t=>{
 t.mock.timers.enable({apis:['setInterval']});
 t.mock.method(ImageCache.prototype,'getOrCreate',async()=>'https://offline.example.test/genesis-pay.png');
 const checkout={order:{orderNo:'GX123',payAmount:3000,status:'PENDING'},payUrl:'https://example.test/pay?order=GX123&amount=30',packageName:'创世结晶储值'};
 const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,{kind:'checkout',checkout}));
 const result=await app.runHandler(handler,app.events.privateMessage({text:'/充值 创世结晶 30',platform:'qq-bot'}));
 assert.equal(requests.length,1);
 assert.equal(result.messages.length,2);
 const view=inspectMessage(result.messages[0].nodes);
 assert.doesNotMatch(view.text,/折|原价|优惠|节省|6\.00 元/);
 assert.match(view.text,/¥30.00/);
 assert.ok(JSON.stringify(result.messages[0].nodes).includes(checkout.payUrl));
 assert.ok(JSON.stringify(result.messages[1].nodes).includes('genesis-pay.png'));
});

test('结晶到账明细只展示已付金额',async t=>{
 const quote={Name:'60道晶',Due:540,Balance:3000,Cap:1600000,Held:0,Yuan:0,Tiers:null};
 const {app}=await gameFixture(t,r=>businessEnvelope(r.bid,{kind:'genesis',quote,paid:'GO123'}));
 const result=await app.runHandler(handler,app.events.privateMessage({text:'/创世结晶 结晶 '+ref,platform:'qq-bot'}));
 const view=inspectMessage(result.messages[0].nodes);
 assert.match(view.text,/已支付 5\.40 创世结晶/);
 assert.doesNotMatch(view.text,/折|原价|优惠|节省/);
});
