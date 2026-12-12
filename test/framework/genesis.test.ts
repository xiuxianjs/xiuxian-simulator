import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import handler from '../../src/response/recharge/pay/res';
import { businessEnvelope, gameFixture } from './fixture';

after(async()=>{await shutdownLogger();});
const ref='r1_lflu_gx_abc_0123456789abcdef01234567';
for(const funding of [true,false]){
 test(funding?'储值仅现金':'商品同价二选一',async t=>{
 const quote={Name:funding?'创世结晶储值':'60道晶',Base:funding?3000:600,Due:funding?3000:540,BP:funding?10000:9000,Balance:3000,Cap:1600000,Held:0,Yuan:funding?30:0,Tiers:null};
 const {app}=await gameFixture(t,request=>businessEnvelope(request.bid,{kind:'genesis',quote,ref}));
 const result=await app.runHandler(handler,app.events.privateMessage({text:funding?'/创世结晶 充值 30':'/充值购买 101',platform:'qq-bot'}));
 const view=inspectMessage(result.messages[0].nodes);
 assert.match(view.text,funding?/30 元/:/5\.40 元/);
 assert.ok(view.commands.includes('/创世结晶 现金 '+ref));
 assert.equal(view.commands.includes('/创世结晶 结晶 '+ref),!funding);
 });
}
test('群聊不发起钱包操作',async t=>{
 const {app,requests}=await gameFixture(t,()=>({}));
 await app.runHandler(handler,app.events.groupMessage({text:'/创世结晶',platform:'qq-bot'}));
 assert.equal(requests.length,0);
});
