import { goTestFixture } from './helpers/go-fixture.mjs';
import { createPresentationHarness } from './helpers/framework-presentation.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import { logger } from 'alemonjs';
logger.error=()=>{};
const state=globalThis.__weeklyClaim={};
const framework = createPresentationHarness(state);
const output=goTestFixture(['test','./internal/httpapi','-run','^TestRobotWeeklyCumulativeTierStatesAndReplay$','-v','-count=1'], {cwd:fileURLToPath(new URL('../../xiuxian-game-server/',import.meta.url)),encoding:'utf8',maxBuffer:64*1024*1024});
const rows=[...output.matchAll(/ROBOT_WEEKLY_CUMULATIVE_CLAIM=(.+)/g)].map(m=>JSON.parse(m[1]));assert.ok(rows.length>0);
const bundle=await build({stdin:{resolveDir:process.cwd(),contents:`export {default as current} from './src/response/recharge/weeklyRebateClaim/res.ts';`},bundle:true,write:false,platform:'node',format:'esm',plugins:[{name:'weekly-claim',setup(b){
 b.onResolve({filter:/^alemonjs$/},()=>({path:pathToFileURL(resolve('node_modules/alemonjs/lib/index.js')).href,external:true}));
 b.onResolve({filter:/^@src\/(utils\/useMessage|response\/(config|robotBusiness))$/},a=>({path:a.path,namespace:'seam'}));
 b.onResolve({filter:/^\.\/client$/},()=>({path:'client',namespace:'seam'}));
 b.onLoad({filter:/.*/,namespace:'seam'},()=>({contents:`
 export const selects=['message.create','private.message.create','interaction.create','private.interaction.create'];
 export const requestBackend=()=>{throw new Error('unexpected legacy request')};
 export const writeContext=()=>({});
 export { useMessage } from 'alemonjs';
 export const runRobotBusiness=async(e,operation,args,decode,next,feedback)=>{const s=globalThis.__weeklyClaim;s.calls.push({operation,args});if(s.row.transport)throw new Error('测试传输失败');const r=s.row.result;if(r.success&&r.branch==='middleware'){e.__res=r;next();return{handled:true}}if(!r.success){await feedback(r.middleware.replies.at(-1));return{handled:true}}return{handled:false,data:decode(r.data,1)}};
 `}));
}}]});
const handlers=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
async function run(kind,row,privateMessage){
 Object.assign(state,{kind,row,sent:[],calls:[],legacy:[],next:0});
 const e={name:privateMessage?'private.message.create':'message.create',UserId:'player',uid:1,MessageId:'weekly-claim',MessageText:row.input,isPrivate:privateMessage};
 await framework.run(handlers[kind], e, ()=>state.next++);await new Promise(resolve=>setImmediate(resolve));
 return state.sent;
}
test('weekly cumulative claims keep tier, delivery, refusal and middleware behavior',async()=>{
 assert.ok(rows.some(row=>row.result.data?.kind==='tier'));
 assert.ok(rows.some(row=>row.result.branch==='middleware'));
 assert.ok(rows.some(row=>row.result.middleware.replies.some(r=>r.text==='奖励已领取')));
 for(const row of rows)for(const privateMessage of [false,true]){
  const actual=await run('current',row,privateMessage);
  assert.deepEqual(state.calls,[{operation:'recharge.weekly-rebate-claim',args:{input:row.input}}]);
  const r=row.result;
  if(r.success&&r.branch==='middleware'){
   assert.equal(state.next,1);assert.equal(actual.length,0);continue;
  }
  assert.equal(state.next,0);assert.equal(actual.length,1);
  const view=bubbleSemantics(actual);
  if(!r.success){
   assert.ok(view.text.includes(r.middleware.replies.at(-1).text),view.text);
   continue;
  }
  assert.ok(view.text.includes(r.data.label));
  assert.ok(view.text.includes(r.data.delivery==='mail'?'已发个人邮件':'已领取'));
  for(const reward of r.data.issued){
   assert.ok(view.text.includes(reward.name));assert.ok(view.text.includes(String(reward.amount)));
  }
  assert.ok(view.commands.includes('/周周返利'));
 }
});
import {bubbleSemantics} from './helpers/bubble-semantics.mjs';
test('weekly claim transport and malformed receipts never report success or retry',async()=>{
 const ready=rows.find(r=>r.result.data?.kind==='tier');
 for(const transport of [true,false]){
  const actual=await run('current',{...ready,transport,result:{...ready.result,data:{}}},true);
  assert.equal(state.calls.length,1);assert.equal(state.next,0);assert.equal(actual.length,1);
  const view=bubbleSemantics(actual);
  assert.doesNotMatch(view.text,/已领取|已发个人邮件/);
  assert.match(view.text,/结果待核对/);
  assert.ok(view.commands.includes('/周周返利') && view.commands.includes('/充值'));
  assert.ok(!view.commands.some(c=>c.startsWith('/周周返利领取')));
 }
});
