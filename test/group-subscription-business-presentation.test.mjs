import { goTestFixture } from './helpers/go-fixture.mjs';
import { createPresentationHarness } from './helpers/framework-presentation.mjs';
import {readFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {build} from 'esbuild';
import { logger } from 'alemonjs';
logger.error=()=>{};
const state=globalThis.__groupSubscription={sent:[],calls:[],next:0,legacyCalls:0};
const framework = createPresentationHarness(state);
const bundle=await build({stdin:{contents:`export {default as current} from './src/response/groupSubscription/res.ts';export {default as old} from 'old-subscription';`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm',plugins:[{name:'group-subscription',setup(b){
 b.onResolve({filter:/^old-subscription$/},()=>({path:'old',namespace:'legacy'}));
 b.onLoad({filter:/.*/,namespace:'legacy'},()=>({loader:'ts',contents:readFileSync(new URL('./fixtures/group-subscription-before-v2.ts.txt',import.meta.url),'utf8'),resolveDir:resolve('src/response/groupSubscription')}));
 b.onResolve({filter:/^@src\/api\/bot$/},()=>({path:resolve('src/api/bot/queries.ts')}));
 b.onResolve({filter:/^alemonjs$/},()=>({path:pathToFileURL(resolve('node_modules/alemonjs/lib/index.js')).href,external:true}));
 b.onResolve({filter:/^@src\/(utils\/useMessage|response\/(config|robotBusiness))$/},a=>({path:a.path,namespace:'seam'}));
 b.onResolve({filter:/^@src\/api\/bot\/(robot-business|context)$/},a=>({path:a.path,namespace:'seam'}));
 b.onResolve({filter:/^\.\/client$/},()=>({path:'client',namespace:'seam'}));
 b.onLoad({filter:/.*/,namespace:'seam'},()=>({contents:`
 export const selects=['message.create','private.message.create','interaction.create','private.interaction.create'];
 export const writeContext=()=>({});
 export const requestBackend=async(bid,operation,args)=>{const s=globalThis.__groupSubscription;if(!s.kind.startsWith('old'))throw new Error('supplementary API');s.legacyCalls++;s.query=args.query;s.body=args.body;;if(s.row.status!==200)throw new Error(s.row.v1?.error?.message??'query failed');return s.row.v1.data};
 export { useMessage } from 'alemonjs';
 export const createBackendReadRequestContext=()=>({requestId:'read',idempotencyKey:'read'});
 export const createBackendRequestContext=()=>({requestId:'legacy',idempotencyKey:'legacy'});
 export const requestRobotBusiness=async(e,op,args,decode,context)=>{const s=globalThis.__groupSubscription;s.reads.push({op,args,context});if(s.readFailure)throw new Error('read failed');const row=s.row;return{success:true,branch:'business',middleware:{identity:{account:{playerId:1}}},data:decode({subscription:row.action==='enable'?{platform:row.arguments.platform,channelId:row.arguments.channelId,botId:row.arguments.botId,targetScope:row.arguments.targetScope,isEnabled:true,failureCount:0,lastDeliveryAt:null,lastError:null,channelState:{state:'blocked'}}:null})}};
 export const runRobotBusiness=async(e,op,args,decode,next,feedback)=>{const s=globalThis.__groupSubscription;s.calls.push({op,args});if(s.transport)throw new Error('transport');const r=s.row.result;if(r.branch==='middleware'){e.__res=r;next();return{handled:true}}if(!r.success){await feedback(r.middleware.replies.at(-1));return{handled:true}}return{handled:false,data:decode(r.data)}};
 `}));
}}]});
const handlers=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const output=goTestFixture(['test','./internal/httpapi','-run','^TestRobotBusinessGroupSubscription','-v','-count=1'], {cwd:fileURLToPath(new URL('../../xiuxian-game-server/',import.meta.url)),encoding:'utf8',maxBuffer:64*1024*1024});
const rows=[...output.matchAll(/ROBOT_GROUP_SUBSCRIPTION=(.+)/g)].map(m=>JSON.parse(m[1]));assert.equal(rows.length,96);
async function run(kind,row,isPrivate){Object.assign(state,{kind,row,sent:[],calls:[],reads:[],next:0,legacyCalls:0});const e={name:'message.create',UserId:'player',uid:1,MessageText:row.text,isPrivate,Platform:row.arguments.platform,ChannelId:row.arguments.channelId,BotId:row.arguments.botId??undefined,Target:row.arguments.targetScope==='channel'?{scope:'channel'}:undefined};await framework.run(handlers[kind], e, ()=>state.next++);return structuredClone(state.sent);}
test('subscription toggles preserve original success and local refusal bubbles',async()=>{
 for(const row of rows.filter(r=>!['muted','no-service','query-fault','write-fault'].includes(r.state)))for(const isPrivate of [row.arguments.isPrivate]){
  const actual=await run('current',row,isPrivate);
  assert.equal(state.calls.length,1);assert.deepEqual(state.calls[0],{op:row.operation,args:row.arguments});assert.equal(state.legacyCalls,0);assert.equal(state.next,0);
  const serialized=JSON.stringify(actual);
  assert.ok(serialized.includes('/通知设置')&&serialized.includes('/我的通知')&&serialized.includes('/我的设置'));
  if(row.result.success){
   assert.deepEqual(state.reads,[{op:'settings.overview',args:{includeGroup:true},context:{requestId:'read',idempotencyKey:'read'}}]);
   assert.ok(serialized.includes(row.action==='enable'?(row.result.data.switched?'已将订阅群切换至本群':'已在本群开启通知订阅'):(row.result.data.disabled?'已关闭群通知订阅':'你当前未开启群通知订阅')));
   assert.ok(serialized.includes(row.action==='enable'?'投递：平台主动通知受限':'投递：群订阅未启用'));
  }else{
   assert.equal(state.reads.length,0);
   assert.ok(serialized.includes('请在需要接收通知的群内使用此功能。'));
  }
  
 }
});
test('subscription middleware calls parent next; transport or invalid receipt offers read-only verification',async()=>{
 await run('current',rows.find(r=>r.state==='muted'),false);assert.equal(state.next,1);assert.equal(state.sent.length,0);assert.equal(state.calls.length,1);
 for(const transport of [false,true]){state.transport=transport;await run('current',{text:'/开启群订阅',arguments:{platform:'qq',channelId:'g',botId:null,targetScope:'group',isPrivate:false},result:{success:true,branch:'business',data:{}}},false);assert.equal(state.calls.length,1);assert.equal(state.next,0);assert.equal(state.legacyCalls,0);assert.equal(state.reads.length,0);assert.equal(state.sent.length,1);assert.ok(JSON.stringify(state.sent).includes('结果待核对'));assert.ok(!JSON.stringify(state.sent).includes('/开启群订阅')); }state.transport=false;
});
test('a failed settings read preserves the confirmed subscription result',async()=>{
 state.readFailure=true;
 const row=rows.find(r=>r.action==='enable'&&r.result.success&&r.result.branch==='business');
 try{
  const actual=JSON.stringify(await run('current',row,false));
  assert.equal(state.calls.length,1);assert.equal(state.reads.length,1);
  assert.ok(actual.includes('结果：已'));
  assert.ok(actual.includes('群订阅暂时无法读取'));
  assert.ok(!actual.includes('结果待核对'));
 }finally{state.readFailure=false;}
});
