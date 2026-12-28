import { rechargeBubbleSemantics } from './helpers/recharge-bubble-semantics.mjs';
import { goTestFixture } from './helpers/go-fixture.mjs';
import { createPresentationHarness } from './helpers/framework-presentation.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import { logger } from 'alemonjs';
logger.error=()=>{};
const state=globalThis.__rechargeQueries={};
const framework = createPresentationHarness(state);
const output=goTestFixture(['test','./internal/httpapi','-run','^TestRobotBusinessRechargeQueries','-v','-count=1'], {cwd:fileURLToPath(new URL('../../xiuxian-game-server/',import.meta.url)),encoding:'utf8',maxBuffer:64*1024*1024});
const rows=[...output.matchAll(/ROBOT_RECHARGE_QUERY=(.+)/g)].map(m=>JSON.parse(m[1]));assert.equal(rows.length,36);
const folders={first:'firstRechargeInfo',newcomer:'newcomerInfo',weekly:'weeklyRebateInfo'};
const contents=Object.entries(folders).map(([kind,folder])=>`export {default as current_${kind}} from './src/response/recharge/${folder}/res.ts';export {default as old_${kind}} from 'old-${kind}';`).join('\n');
const bundle=await build({stdin:{resolveDir:process.cwd(),contents},bundle:true,write:false,platform:'node',format:'esm',plugins:[{name:'recharge-queries',setup(b){
 b.onResolve({filter:/^alemonjs$/},()=>({path:pathToFileURL(resolve('node_modules/alemonjs/lib/index.js')).href,external:true}));
 b.onResolve({filter:/^old-/},a=>({path:a.path.slice(4),namespace:'legacy'}));
 b.onLoad({filter:/.*/,namespace:'legacy'},a=>({loader:'ts',contents:readFileSync(new URL(`./fixtures/recharge-${a.path}-info-before-v2.ts.txt`,import.meta.url),'utf8'),resolveDir:resolve('src/response/recharge/'+folders[a.path])}));
 b.onResolve({filter:/^@src\/(utils\/useMessage|response\/(config|robotBusiness))$/},a=>({path:a.path,namespace:'seam'}));
 b.onResolve({filter:/^\.\/client$/},()=>({path:'client',namespace:'seam'}));
 b.onLoad({filter:/.*/,namespace:'seam'},()=>({contents:`
 export const selects=['message.create','private.message.create','interaction.create','private.interaction.create'];
 export { useMessage } from 'alemonjs';
 export const requestBackend=async(bid,operation,args)=>{const s=globalThis.__rechargeQueries;s.legacy.push({operation,args});if(s.mode==='current')throw new Error('supplementary API');if(s.row.transport||s.row.status!==200)throw new Error('query failed');return s.row.v1.data};
 export const runRobotBusiness=async(e,operation,args,decode,next,feedback)=>{const s=globalThis.__rechargeQueries;s.calls.push({operation,args});if(s.row.transport)throw new Error('query failed');const r=s.row.result;if(r.success&&r.branch==='middleware'){e.__res=r;next();return{handled:true}}if(!r.success){await feedback(r.middleware.replies.at(-1));return{handled:true}}return{handled:false,data:decode(r.data,1)}};
 `}));
}}]});
const handlers=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
async function run(mode,row,isPrivate){
 Object.assign(state,{mode,row,sent:[],calls:[],legacy:[],next:0});
 const e={name:isPrivate?'private.message.create':'message.create',UserId:'player',uid:1,MessageId:'recharge-query',MessageText:'查询',isPrivate};
 await framework.run(handlers[mode+'_'+row.kind], e, ()=>state.next++);await new Promise(resolve=>setImmediate(resolve));return state.sent;
}
for(const group of ['first','newcomer','weekly']) test(group+' recharge query preserves status, rewards and actions',async()=>{
 for(const row of rows.filter(r=>r.state!=='muted' && r.kind===group))for(const privateMessage of [false,true]){
  const actual=await run('current',row,privateMessage);assert.deepEqual(state.calls,[{operation:'recharge.'+row.kind+'-info',args:{}}]);assert.equal(state.legacy.length,0);assert.equal(state.next,0);
  if(row.kind==='newcomer' && !row.result.success){
    const view=rechargeBubbleSemantics(actual);
    assert.ok(view.text.includes('活动已结束') || view.text.includes('加载失败'));
    assert.ok(view.commands.includes('/我的权益') && view.commands.includes('/充值'));
    continue;
  }
  if(row.kind==='newcomer' && row.result.success){
    const view=rechargeBubbleSemantics(actual);
    const data=row.result.data;
    assert.ok(view.text.includes('第'+data.currentDay+'/'+data.contentDays+'天'));
    assert.ok(view.text.includes('合资格实付'+data.todayRechargedAmount/100+'元'));
    assert.ok(view.text.includes('门槛'+data.thresholdAmount/100+'元'));
    assert.deepEqual(view.commands.filter(c=>c.startsWith('/新人返利领取')),data.rewards.some(r=>r.canClaim)?['/新人返利领取 全部']:[]);
    for(const reward of data.rewards){
      assert.ok(view.text.includes('第'+reward.day+'天'));
      assert.ok(view.text.includes(reward.rewardText.replace(/\s/g,'')));
      assert.ok(view.text.includes(reward.canClaim && reward.day===data.currentDay?'可领取':reward.statusTag.replace('✓','')));
    }
    continue;
  }
  if(row.kind==='first' && !row.result.success){
    const view=rechargeBubbleSemantics(actual);
    assert.ok(view.text.includes('首充奖励暂未获取'));
    assert.ok(view.commands.includes('/礼包奖励') && view.commands.includes('/充值'));
    continue;
  }
  if(row.kind==='first' && row.result.success){
    const view=rechargeBubbleSemantics(actual);
    const tiers=row.result.data.tiers;
    assert.deepEqual(view.commands.filter(c=>c.startsWith('/领取礼包奖励')),tiers.some(t=>t.status==='claimable')?['/领取礼包奖励 全部']:[]);
    for(const tier of tiers.slice(0,5)){
      assert.ok(view.text.includes(tier.tierAmountYuan+'元档'));
      assert.ok(view.text.includes(({claimable:'可领取',claimed:'已领取',locked:'未解锁'})[tier.status]));
      assert.ok(view.text.includes(tier.rewardText.replace(/\s/g,'')));
    }
    continue;
  }
  const view=rechargeBubbleSemantics(actual);
  const data=row.result.data;
  assert.ok(view.commands.includes('/充值') && view.commands.includes('/我的权益'));
  if(!row.result.success){
    assert.ok(view.text.includes('加载失败'));
    assert.ok(view.commands.includes('/周周返利'));
    continue;
  }
  assert.ok(view.text.includes(data.deadlineText.replace(/[\s·,，()（）]/g,'')));
  assert.ok(view.text.includes('本周累充：'+Number(data.weekRechargeText)+'元'));
  assert.ok(view.text.includes('账号需满'+data.minAccountDays+'天'));
  assert.ok(view.text.includes('当前可领：'+data.loop.claimableCount+'次'));
  assert.ok(view.commands.includes('/周周返利 全部'));
  if(data.unavailableReason)assert.ok(view.text.includes('活动未开放'));
  const eligible=data.eligible && !data.unavailableReason && (data.rewards.some(t=>t.canClaim)||data.loop.canClaim);
  assert.deepEqual(view.commands.filter(c=>c.startsWith('/周周返利领取')),eligible?['/周周返利领取 全部 '+data.weekStart+' '+data.loop.expectedLoopCount]:[]);
 }
});
test('only recharge query middleware advances next; malformed DTO and transport errors preserve original failure bubble',async()=>{
 for(const row of rows.filter(r=>r.state==='muted')){await run('current',row,false);assert.equal(state.calls.length,1);assert.equal(state.sent.length,0);assert.equal(state.next,1);}
 for(const kind of Object.keys(folders)){
  const ready=rows.find(r=>r.kind===kind&&r.result.success&&r.result.branch==='business');assert.ok(ready);
  for(const transport of [false,true]){
   const row={...ready,transport,v1:{data:{}},result:{...ready.result,data:{}}};
   const actual=await run('current',row,true);assert.equal(state.calls.length,1);assert.equal(state.legacy.length,0);assert.equal(state.next,0);
   if(kind==='newcomer'){
     const view=rechargeBubbleSemantics(actual);
     assert.ok(view.text.includes('加载失败'));
     assert.ok(view.commands.includes('/新人返利') && view.commands.includes('/充值'));
     continue;
   }
   if(kind==='first'){
     const view=rechargeBubbleSemantics(actual);
     assert.ok(view.text.includes('首充奖励暂未获取'));
     assert.ok(view.commands.includes('/礼包奖励') && view.commands.includes('/充值'));
     continue;
   }
   const view=rechargeBubbleSemantics(actual);
   assert.ok(view.text.includes('加载失败'));
   assert.ok(view.commands.includes('/周周返利') && view.commands.includes('/充值'));
  }
 }
});
