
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
const state=globalThis.__firstClaim={};
const framework = createPresentationHarness(state);
globalThis.__firstError=class BackendAPIError extends Error {};
const output=goTestFixture(['test','./internal/httpapi','-run','^TestRobotBusinessFirstRechargeClaim','-v','-count=1'], {cwd:fileURLToPath(new URL('../../xiuxian-game-server/',import.meta.url)),encoding:'utf8',maxBuffer:64*1024*1024});
const rows=[...output.matchAll(/ROBOT_FIRST_RECHARGE_CLAIM=(.+)/g)].map(m=>JSON.parse(m[1]));assert.equal(rows.length,100);
const repeats=[...output.matchAll(/ROBOT_FIRST_RECHARGE_REPEAT=(.+)/g)].map(m=>JSON.parse(m[1]));assert.ok(repeats.length>0);
const bundle=await build({stdin:{resolveDir:process.cwd(),contents:`export {default as current} from './src/response/recharge/firstRechargeClaim/res.ts';export {default as old} from 'old-first-claim';`},bundle:true,write:false,platform:'node',format:'esm',plugins:[{name:'first-claim',setup(b){
 b.onResolve({filter:/^alemonjs$/},()=>({path:pathToFileURL(resolve('node_modules/alemonjs/lib/index.js')).href,external:true}));
 b.onResolve({filter:/^old-first-claim$/},()=>({path:'old',namespace:'legacy'}));
 b.onLoad({filter:/.*/,namespace:'legacy'},()=>({loader:'ts',contents:readFileSync(new URL('./fixtures/first-recharge-claim-before-v2.ts.txt',import.meta.url),'utf8'),resolveDir:resolve('src/response/recharge/firstRechargeClaim')}));
 b.onResolve({filter:/^@src\/(utils\/useMessage|response\/(config|robotBusiness))$/},a=>({path:a.path,namespace:'seam'}));
 b.onResolve({filter:/^(\.\/client|@src\/api\/bot\/client)$/},()=>({path:'client',namespace:'seam'}));
 b.onLoad({filter:/.*/,namespace:'seam'},()=>({resolveDir:process.cwd(),contents:`
 import {getCurrentEvent} from 'alemonjs';
 import {receiveRepeatPresentation} from './src/api/bot/repeat-presentation.ts';
 export const BackendAPIError=globalThis.__firstError;
 export const selects=['message.create','private.message.create','interaction.create','private.interaction.create'];
 export const writeContext=()=>({});
 export { useMessage } from 'alemonjs';
 export const requestBackend=async(bid,operation,args)=>{const s=globalThis.__firstClaim;s.legacy.push({operation,args});if(s.kind==='current')throw new Error('supplementary API');if(s.row.transport)throw new Error('测试传输失败');receiveRepeatPresentation(getCurrentEvent(),'player',1,s.row.v1?.presentation);if(s.row.status!==200)throw new BackendAPIError(s.row.v1?.error?.message??('HTTP '+s.row.status));return s.row.v1.data};
 export const runRobotBusiness=async(e,operation,args,decode,next,feedback)=>{const s=globalThis.__firstClaim;s.calls.push({operation,args});if(s.row.transport)throw new Error('测试传输失败');const r=s.row.result;if(r.success&&r.branch==='middleware'){e.__res=r;next();return{handled:true}}if(!r.success){await feedback(r.middleware.replies.at(-1));return{handled:true}}return{handled:false,data:decode(r.data,1)}};
 `}));
}}]});
const handlers=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
async function run(kind,row,privateMessage){
 Object.assign(state,{kind,row,sent:[],calls:[],legacy:[],next:0});
 const e={name:privateMessage?'private.message.create':'message.create',UserId:'player',uid:1,MessageId:'first-claim',MessageText:row.input,isPrivate:privateMessage};
 await framework.run(handlers[kind], e, ()=>state.next++);await new Promise(resolve=>setImmediate(resolve));
 return state.sent;
}
function verifyReceipt(actual,row){
 const view=rechargeBubbleSemantics(actual);
 assert.ok(view.commands.includes('/礼包奖励') && view.commands.includes('/充值') && view.commands.includes('/我的权益'));
 assert.ok(!view.commands.some(c=>c.startsWith('/领取礼包奖励')));
 const receipt=row.result.data;
 if(row.result.success && receipt?.issued?.length && !row.transport){
   assert.ok(view.text.includes('已领取'+receipt.tierYuan+'元档'));
   for(const reward of receipt.issued){
     const name=({SPIRIT_STONE:'灵石',SPIRIT_CRYSTAL:'灵晶',SPIRIT_MILK:'道晶'})[reward.name]??reward.name;
     assert.ok(view.text.includes(name+'x'+reward.amount),view.text+' / '+name);
   }
 }else if(row.result.success || row.transport){
   assert.ok(view.text.includes('结果待核对'));
 }else{
   const reason=row.result.middleware.replies.at(-1).text.split('\n\n')[0];
   assert.ok(view.text.includes(reason.replace(/[\s·,，()（）]/g,'')) || view.text.includes('结果待核对'));
 }
}
test('first recharge claim preserves issued rewards and safe navigation',async()=>{
 for(const row of [...rows,...repeats].filter(r=>r.state!=='muted'))for(const privateMessage of [false,true]){
  const actual=await run('current',row,privateMessage);assert.deepEqual(state.calls,[{operation:'recharge.first-claim',args:row.arguments}]);assert.equal(state.legacy.length,0);assert.equal(state.next,0);
  verifyReceipt(actual,row);
 }
});
test('first recharge claim only middleware advances next; empty rewards, malformed DTO and transport errors require checking',async()=>{
 for(const row of rows.filter(r=>r.state==='muted')){await run('current',row,false);assert.equal(state.calls.length,1);assert.equal(state.sent.length,0);assert.equal(state.next,1);}
 const ready=rows.find(r=>r.state==='ready'&&r.status===200);
 for(const variant of ['empty','malformed','transport']){
  const data=variant==='empty'?{...ready.result.data,issued:[]}:{};
  const oldData=variant==='empty'?{...ready.v1.data,result:{...ready.v1.data.result,issued:[]}}:{};
  const row={...ready,transport:variant==='transport',v1:{data:oldData},result:{...ready.result,data}};
  const actual=await run('current',row,true);assert.equal(state.calls.length,1);assert.equal(state.legacy.length,0);assert.equal(state.next,0);verifyReceipt(actual,row);
 }
});
