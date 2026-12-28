import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createResult, ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';
after(()=>shutdownLogger());
const friend={friendId:112,friendName:'青禾',friendRealm:'筑基初期',intimacy:110,spiritBondLevel:'共修'};
const oath={itemId:30,name:'白首盟书',quantity:2,oathType:'normal',desc:'普通誓约'};
const preflight={initiatorName:'青云',target:null,oathItems:[oath],friends:[friend],currentPage:1,totalPages:1,totalCount:1};
const selection={...preflight,target:{id:112,name:'青禾'},oathItems:[oath,{...oath,itemId:31,name:'三生同心笺',oathType:'advanced',quantity:1}]};
const proposal={proposalId:31,proposerId:112,fromName:'青禾',intimacy:110,createdAt:'2026-12-20T08:00:00Z'};
test('结缘候选、誓约选择、申请列表和处理回执使用服务端事实并保留五键',async t=>{
 let raw:unknown; let reply:Record<string,unknown>|undefined;
 const {app,requests}=await gameFixture(t,req=>reply?businessEnvelope(req.bid,undefined,[reply]):businessEnvelope(req.bid,raw));
 app.actions.on('mention.get',()=>[createResult(ResultCode.Ok,'No mentions',[])]);
 await app.mount({responseRouter:app.run(createGameRouter).router});
 const cases=[
 ['/结为道侣',{mode:'friends',preflight},['青禾 #112','灵契值：110','白首盟书 ×2'],['/结为道侣 青禾','/同意道侣']],
 ['/结为道侣 青禾',{mode:'command',command:{code:'SELECTION_REQUIRED',preflight:selection,result:null}},['青禾 #112','请选择誓约道具','现有：2 件'],['/结为道侣 112 1','/结为道侣 112 2']],
 ['/结为道侣 青禾',{mode:'command',command:{code:'COMPLETED',preflight:selection,result:{initiatorName:'青云',mutation:{success:true,message:'道侣申请已发送'}}}},['道侣申请已发送','等待对方同意'],['/同意道侣 青云','/拒绝道侣 青云']],
 ['/同意道侣',{mode:'list',received:[proposal]},['青禾 #112','申请编号：31','待本人处理','申请时间：2026-12-20 16:00:00'],['/同意道侣 青禾','/拒绝道侣 青禾']],
 ['/同意道侣',{mode:'list',received:[]},['暂无待处理'],[]],
 ['/同意道侣 青禾',{mode:'result',message:'你与「青禾」结为道侣'},['已同意道侣申请'],['/同意道侣']],
 ['/拒绝道侣 青禾',{mode:'result',message:'已拒绝道侣申请'},['已拒绝道侣申请'],['/同意道侣']],
 ['/同意道侣 青禾',{},['结果待核对'],['/同意道侣']],
 ['/同意道侣',{},['加载失败'],['/同意道侣']]
 ] as const;
 for(const [cmd,data,texts,actions] of cases){raw=data;const result=await app.dispatch(app.events.privateMessage({text:cmd,platform:'qq-bot'}));assert.deepEqual(result.errors,[]);assert.equal(result.messages.length,1);const view=inspectMessage(result.messages[0].nodes);for(const text of texts)assert.ok(view.text.includes(text),view.text);for(const action of actions)assert.ok(view.commands.includes(action),action);assert.ok(view.commands.includes('/我的道侣'));assert.deepEqual(view.commands.slice(-5),globalNavigationCommands);}
 reply={title:'',heading:'',text:'你没有誓约道具，无法发起道侣申请',quote:'需要持有「白首盟书」或「三生同心笺」',buttons:[],advice:[]};
 const result=await app.dispatch(app.events.privateMessage({text:'/结为道侣 青禾',platform:'qq-bot'}));const view=inspectMessage(result.messages[0].nodes);assert.match(view.text,/没有誓约道具/);assert.ok(view.commands.includes('/商店'));assert.ok(view.commands.includes('/我的道侣'));assert.equal(requests.length,cases.length+1);
});

test('结缘候选仅请求气泡字段，旧列表与精简页逐节点一致', async t => {
  let raw: unknown;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, raw));

  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const count of [0, 11]) {
    const page = { currentPage: count ? 2 : 1, totalPages: count ? 2 : 1, totalCount: count, friends: count ? [friend] : [] };
    const send = () => app.dispatch(app.events.privateMessage({ text: '/结为道侣 2', platform: 'qq-bot' }));

    raw = { mode: 'friends', preflight: { ...preflight, ...page } };
    const old = await send();

    raw = { mode: 'friends', page: { ...page, oathItems: [{ name: oath.name, quantity: oath.quantity }] } };
    const current = await send();

    assert.deepEqual(current.errors, []);
    assert.equal(requests.at(-1)?.listPage, 'v1/2');
    assert.deepEqual(requests.at(-1)?.body.arguments, { mode: 'friends', page: '2' });
    assert.deepEqual(current.messages[0].nodes, old.messages[0].nodes);
    assert.match(inspectMessage(current.messages[0].nodes).text, /白首盟书 ×2/);
  }
});
