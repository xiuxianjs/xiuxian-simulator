import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(()=>shutdownLogger());
const access={canUseFifthLayerFeature:true,realmName:'筑基初期'};
const partner={partnerId:12,partnerName:'青禾',partnerRealm:'筑基初期',displayPartnerName:'青禾',displayPartnerRealm:'筑基初期',intimacy:100,spiritBondLevel:'初识',tongxin:10,oathType:'normal',blessingPercent:5,dualCultivationExp:20,dailyDualCultivationUsed:0,dailyDungeonUsed:2,dailyGiftUsed:1,companionSince:'2026-12-01',companionMessage:'今日陪伴尚未完成。',anniversaryMessage:null};
const task={taskType:'dungeon',limit:5,completedCount:2,earnedTongxin:4,rewardAmounts:[2]};
test('道侣主页和任务状态、角色关系与入口均按真实查询展示',async t=>{
 let raw:unknown; let reply:Record<string,unknown>|undefined;
 const {app,requests}=await gameFixture(t,req=>reply?businessEnvelope(req.bid,undefined,[reply]):businessEnvelope(req.bid,raw));
 await app.mount({responseRouter:app.run(createGameRouter).router});
 for(const [cmd,data,texts,actions] of [
 ['/我的道侣',{access,companion:partner,noCompanionMessage:null},['青禾 #12','已结为道侣','结缘日期：2026-12-01','同心值：10','双修：0/1'],['/道侣任务','/双修','/赠送 12','/道侣签到','/道侣月卡','/一键照料道侣灵田 12','/升级誓约','/解除道侣','/更多 社交']],
 ['/道侣',{access,companion:{...partner,oathType:'advanced'},noCompanionMessage:null},['高级誓约'],['/解除道侣','/更多 社交']],
 ['/道侣任务',{mode:'tasks',access,hasCompanion:true,tasks:[task,{...task,taskType:'dual_cultivation',limit:1,completedCount:1},{...task,taskType:'gift',limit:2,completedCount:0}]},['进行中','进度：2/5','已完成','未开始','已获得：4 同心值'],['/双修','/我的道侣']],
 ['/道侣任务',{mode:'tasks',access,hasCompanion:true,tasks:[{...task,completedCount:5}]},['今日任务全部完成'],['/我的道侣']],
 ['/道侣任务',{mode:'tasks',access,hasCompanion:true,tasks:[]},['暂无道侣任务'],['/我的道侣']],
 ['/道侣任务 领取',{mode:'auto-claim-hint',message:'道侣任务奖励已改为自动发放，完成活动即可获得同心值'},['自动发放'],['/道侣任务','/我的道侣']],
 ['/我的道侣',{},['加载失败'],['/我的道侣','/更多 社交']],
 ['/道侣任务',{},['加载失败'],['/道侣任务','/我的道侣']]
 ] as const){
 raw=data; const result=await app.dispatch(app.events.privateMessage({text:cmd,platform:'qq-bot'}));
 assert.deepEqual(result.errors,[]); assert.equal(result.messages.length,1);
 const view=inspectMessage(result.messages[0].nodes);
 for(const text of texts)assert.ok(view.text.includes(text),view.text);
 for(const action of actions)assert.ok(view.commands.includes(action),action);
 assert.deepEqual(view.commands.slice(-5),globalNavigationCommands);
 if(cmd==='/道侣')assert.ok(!view.commands.includes('/升级誓约'));
 }
 for(const cmd of ['/我的道侣','/道侣任务']){
 reply={title:'道侣',heading:'',text:'你当前没有道侣',buttons:[{label:'结缘',command:'/结为道侣'}],advice:[]};
 const result=await app.dispatch(app.events.privateMessage({text:cmd,platform:'qq-bot'}));
 const view=inspectMessage(result.messages[0].nodes); assert.match(view.text,/尚未结为道侣/); assert.ok(view.commands.includes('/结为道侣')); assert.ok(!view.commands.includes('/双修')); assert.deepEqual(view.commands.slice(-5),globalNavigationCommands);
 }
 assert.equal(requests.length,10);
});
