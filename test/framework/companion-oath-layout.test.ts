import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(()=>shutdownLogger());
const breakupRef='r1_1_cbk_abc_0123456789abcdef01234567';
const oathRef='r1_1_o_abc_0123456789abcdef01234567';
const breakup={mode:'preview',partnerName:'青禾',partnerId:12,reference:breakupRef};
const upgrade={reference:oathRef,preview:{partnerName:'青禾',partnerId:12,currentBlessingPercent:2,upgradedBlessingPercent:4}};
test('解除与升级明确确认影响、取消入口及完整回执，未知结果不重复提交',async t=>{
 let raw:unknown;let feedback:Record<string,unknown>|undefined;
 const {app,requests}=await gameFixture(t,req=>feedback?businessEnvelope(req.bid,undefined,[feedback]):businessEnvelope(req.bid,raw));
 await app.mount({responseRouter:app.run(createGameRouter).router});
 const cases=[
 ['/解除道侣',breakup,['待确认解除','普通好友','灵契值、个人同心值及已有纪念物','结缘日期及纪念日记录','消耗：无'],true],
 ['/升级誓约',upgrade,['待确认升级','青禾 #12','+2% → +4%','三生同心笺 ×1','同心玉佩 ×1','仙途同心佩 ×1','结缘日期、灵契值、同心值'],true],
 ['/解除道侣 确认 '+breakupRef,{mode:'result',message:'道侣关系已解除',narrativeText:'原有叙事'},['解除成功','原有叙事','普通好友'],false],
 ['/升级誓约 确认 '+oathRef,{success:true,partnerName:'青禾',message:'高级誓约已生效'},['升级成功','高级誓约','纪念日奖励'],false],
 ['/解除道侣 确认 '+breakupRef,{},['结果待核对'],false],['/升级誓约 确认 '+oathRef,upgrade,['结果待核对'],false],['/解除道侣',{},['确认页加载失败'],false]
 ] as const;
 for(const [command,data,texts,preview] of cases)for(const priv of [true,false]){
 raw=data;
 const result=await app.dispatch(priv?app.events.privateMessage({text:command,platform:'qq-bot'}):app.events.groupMessage({text:command,platform:'qq-bot'}));
 assert.deepEqual(result.errors,[]);assert.equal(result.messages.length,1);const view=inspectMessage(result.messages[0].nodes);
 for(const text of texts)assert.ok(view.text.includes(text),view.text);
 assert.ok(view.commands.includes('/我的道侣'));assert.deepEqual(view.commands.slice(-5),globalNavigationCommands);
 assert.equal(view.commands.includes(command.startsWith('/解除')?'/解除道侣 确认 '+breakupRef:'/升级誓约 确认 '+oathRef),preview);
 }
 for(const [command,reason]of [['/升级誓约','缺少三生同心笺'],['/解除道侣 确认 '+breakupRef,'你当前没有道侣']]){
 feedback={title:'',heading:'',text:reason,buttons:[],advice:[]};const result=await app.dispatch(app.events.privateMessage({text:command,platform:'qq-bot'}));const view=inspectMessage(result.messages[0].nodes);assert.match(view.text,/操作未完成/);assert.ok(view.commands.includes('/我的道侣'));if(command.startsWith('/升级'))assert.ok(view.commands.includes('/商店'));assert.ok(!view.commands.some(cmd=>cmd.endsWith(' 确认')));
 }
 assert.equal(requests.length,cases.length*2+2);
});
