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
const state=globalThis.__newcomerClaim={};
const framework = createPresentationHarness(state);
globalThis.__newcomerError=class BackendAPIError extends Error {};
const output=goTestFixture(['test','./internal/httpapi','-run','^TestRobotBusinessNewcomerRechargeClaim','-v','-count=1'], {cwd:fileURLToPath(new URL('../../xiuxian-game-server/',import.meta.url)),encoding:'utf8',maxBuffer:64*1024*1024});
const rows=[...output.matchAll(/ROBOT_NEWCOMER_RECHARGE_CLAIM=(.+)/g)].map(m=>JSON.parse(m[1]));assert.equal(rows.length,200);
const bundle=await build({stdin:{resolveDir:process.cwd(),contents:`export {default as current} from './src/response/recharge/newcomerClaim/res.ts';export {default as old} from 'old-newcomer-claim';`},bundle:true,write:false,platform:'node',format:'esm',plugins:[{name:'newcomer-claim',setup(b){
 b.onResolve({filter:/^alemonjs$/},()=>({path:pathToFileURL(resolve('node_modules/alemonjs/lib/index.js')).href,external:true}));
 b.onResolve({filter:/^old-newcomer-claim$/},()=>({path:'old',namespace:'legacy'}));
 b.onLoad({filter:/.*/,namespace:'legacy'},()=>({loader:'ts',contents:readFileSync(new URL('./fixtures/newcomer-recharge-claim-before-v2.ts.txt',import.meta.url),'utf8'),resolveDir:resolve('src/response/recharge/newcomerClaim')}));
 b.onResolve({filter:/^@src\/(utils\/useMessage|response\/(config|robotBusiness))$/},a=>({path:a.path,namespace:'seam'}));
 b.onResolve({filter:/^(\.\/client|@src\/api\/bot\/client)$/},()=>({path:'client',namespace:'seam'}));
 b.onLoad({filter:/.*/,namespace:'seam'},()=>({resolveDir:process.cwd(),contents:`
 import {getCurrentEvent} from 'alemonjs';
 import {receiveRepeatPresentation} from './src/api/bot/repeat-presentation.ts';
 export const BackendAPIError=globalThis.__newcomerError;
 export const selects=['message.create','private.message.create','interaction.create','private.interaction.create'];
 export const writeContext=()=>({});
 export { useMessage } from 'alemonjs';
 export const requestBackend=async(bid,operation,args)=>{const s=globalThis.__newcomerClaim;s.legacy.push({operation,args});if(s.kind==='current')throw new Error('supplementary API');if(s.row.transport)throw new Error('测试传输失败');receiveRepeatPresentation(getCurrentEvent(),'player',1,s.row.v1?.presentation);if(s.row.status!==200)throw new BackendAPIError(s.row.v1?.error?.message??('HTTP '+s.row.status));return s.row.v1.data};
 export const runRobotBusiness=async(e,operation,args,decode,next,feedback)=>{const s=globalThis.__newcomerClaim;s.calls.push({operation,args});if(s.row.transport)throw new Error('测试传输失败');const r=s.row.result;if(r.success&&r.branch==='middleware'){e.__res=r;next();return{handled:true}}if(!r.success){await feedback(r.middleware.replies.at(-1));return{handled:true}}return{handled:false,data:decode(r.data,1)}};
 `}));
}}]});
const handlers=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
async function run(kind,row,privateMessage){
 Object.assign(state,{kind,row,sent:[],calls:[],legacy:[],next:0});
 const e={name:privateMessage?'private.message.create':'message.create',UserId:'player',uid:1,MessageId:'newcomer-claim',MessageText:row.input,isPrivate:privateMessage};
 await framework.run(handlers[kind], e, ()=>state.next++);await new Promise(resolve=>setImmediate(resolve));
 return state.sent;
}
test('newcomer claim preserves rewards and safe navigation',async()=>{
 for(const row of rows.filter(r=>r.state!=='muted'))for(const privateMessage of [false,true]){
  const actual=await run('current',row,privateMessage);assert.deepEqual(state.calls,[{operation:'recharge.newcomer-claim',args:row.arguments}]);assert.equal(state.legacy.length,0);assert.equal(state.next,0);
  const view=rechargeBubbleSemantics(actual);
  assert.ok(view.commands.includes('/新人返利') && view.commands.includes('/充值') && view.commands.includes('/我的权益'));
  assert.ok(!view.commands.some(c=>c.startsWith('/新人返利领取')));
  if(row.result.success){
    assert.ok(view.text.includes('第'+row.result.data.dayIndex+'天'));
    assert.ok(view.text.includes(row.result.data.rewardText.replace(/\s/g,'')));
  }else{
    const reason=row.result.middleware.replies.at(-1).text.split('\n\n')[0];
    assert.ok(view.text.includes(reason.replace(/[\s·,，()（）]/g,'')) || view.text.includes('结果待核对'));
  }
 }
});
test('newcomer claim only middleware advances next; empty rewards, malformed DTO and transport errors keep the review action',async()=>{
 for(const row of rows.filter(r=>r.state==='muted')){await run('current',row,false);assert.equal(state.calls.length,1);assert.equal(state.sent.length,0);assert.equal(state.next,1);}
 const ready=rows.find(r=>r.state==='ready'&&r.status===200);
 for(const variant of ['empty','malformed','transport']){
  const data=variant==='empty'?{...ready.result.data,rewardText:'无'}:{};
  const row={...ready,transport:variant==='transport',v1:{data},result:{...ready.result,data}};
  const actual=await run('current',row,true);assert.equal(state.calls.length,1);assert.equal(state.legacy.length,0);assert.equal(state.next,0);const view=rechargeBubbleSemantics(actual);
  assert.ok(view.commands.includes('/新人返利'));
  assert.ok(!view.commands.some(c=>c.startsWith('/新人返利领取')));
  if(variant==='empty')assert.ok(view.text.includes('获得：无'));
  else assert.ok(view.text.includes('领取结果暂未确认'));
 }
});
