import { goTestFixture } from './helpers/go-fixture.mjs';
import { createPresentationHarness } from './helpers/framework-presentation.mjs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';


const state = globalThis.__guildLeadershipEndPresentation = { raw: null, sent: [], calls: 0 };
const framework = createPresentationHarness(state);
const bundle = await build({
  stdin: { contents: `export {default as dissolve} from './src/response/guild/dissolveGuild/res.ts';export {default as impeach} from './src/response/guild/impeachLeader/res.ts';`, resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'esm',
  plugins: [{ name: 'ranking-query-seam', setup(builder) {
    builder.onResolve({ filter: /^alemonjs$/ }, () => ({ path: pathToFileURL(resolve('node_modules/alemonjs/lib/index.js')).href, external: true }));
    builder.onResolve({ filter: /^@src\/(utils\/useMessage|response\/config|response\/robotBusiness)$/ }, args => ({ path: args.path, namespace: 'seam' }));
    builder.onResolve({ filter: /^\.\/client$/ }, () => ({ path: 'client', namespace: 'seam' }));
    builder.onLoad({ filter: /.*/, namespace: 'seam' }, () => ({ contents: `export const selects=['message.create','private.message.create','interaction.create','private.interaction.create'];export const requestBackend=()=>{throw new Error('unexpected game API');};export const writeContext=()=>({});export { useMessage } from 'alemonjs';export const runRobotBusiness=async(e,op,args,decode,next,feedback)=>{const state=globalThis.__guildLeadershipEndPresentation;state.calls++;if(state.transportError){throw new Error('网络超时');}if(state.failure){await feedback(state.raw);return {handled:true};}return {handled:false,data:decode(state.raw)};};` }));
  }}]
});
const handlers = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const flatten = nodes => nodes.flatMap(node => Array.isArray(node.value) ? flatten(node.value) : [node]);
async function render(name, text, raw, failure=false) {
  state.failure=failure;
  state.raw = raw; state.sent = []; state.calls = 0;
  const event = { name: 'message.create', UserId: 'player', MessageText: text, isPrivate: true, uid:1 };
  await framework.run(handlers[name], event, async () => { throw new Error('unexpected next'); });
  assert.equal(state.calls, 1); assert.equal(state.sent.length, raw.outcome === 'no_match' ? 0 : 1);
  if (!state.sent.length) return [];
  return flatten(state.sent[0]);
}
const textOf = nodes => nodes.map(node => String(node.value ?? '')).join('');
const commands = nodes => nodes.filter(node => ['MD.button', 'Button'].includes(node.type)).map(node => node.options.data);


const output=goTestFixture(['test','./internal/httpapi','-run','^TestRobotBusinessGuildLeadershipEndConfirmationTransactionsAndReplay$','-v','-count=1'], {cwd:fileURLToPath(new URL('../../xiuxian-game-server/',import.meta.url)),encoding:'utf8',maxBuffer:4*1024*1024});
const receipts=[...output.matchAll(/ROBOT_GUILD_LEADERSHIP_END_RESPONSE=([^|]+)\|([^|]+)\|(.+)/g)].map(m=>({op:m[1],result:JSON.parse(m[3]).data}));
test('dissolve keeps original confirmation, refunds, failure heading and branch navigation',async()=>{
 for(const row of receipts.filter(r=>r.op==='guild.dissolve')){
  const raw=row.result.success?row.result.data:row.result.middleware.replies.at(-1),nodes=await render('dissolve','/解散宗门',raw,!row.result.success),text=textOf(nodes);
  if(!row.result.success){assert.ok(text.includes('解散失败'));assert.ok(text.includes(raw.text));if(raw.buttons.length){for(const button of raw.buttons)assert.ok(commands(nodes).includes(button.command));}else assert.ok(commands(nodes).includes('/我的宗门'));}
  else if(raw.outcome==='confirmation_required'){assert.ok(text.includes('待确认解散'));assert.ok(text.includes(raw.guildName+' #'+raw.guildId));assert.ok(text.includes('宗门灵石将平分给所有成员'));assert.ok(commands(nodes).includes('/解散宗门'));assert.ok(commands(nodes).includes('/我的宗门'));}
  else{assert.ok(text.includes('解散成功'));assert.ok(text.includes(raw.message));assert.ok(text.includes('每位成员 '+raw.refundPerMember+' 灵石'));assert.ok(commands(nodes).includes('/我的宗门'));assert.ok(commands(nodes).includes('/我'));}
 }
});
test('impeachment preserves receipts and repeat suffix with guild navigation',async()=>{
 for(const row of receipts.filter(r=>r.op==='guild.impeach')){
  const raw=row.result.success?row.result.data:row.result.middleware.replies.at(-1),nodes=await render('impeach','/弹劾宗主',raw,!row.result.success);
  assert.ok(textOf(nodes).includes(row.result.success?raw.message:raw.text));assert.ok(commands(nodes).includes('/我的宗门'));assert.deepEqual(commands(nodes).slice(-5),['/我','/属性面板','/查看主线','/我的活动','/商店']);
 }
});
test('leadership transport errors keep original feedback without another game request',async()=>{
 state.transportError=true;
 try{for(const name of ['dissolve','impeach']){const nodes=await render(name,name==='dissolve'?'/解散宗门':'/弹劾宗主',{});assert.ok(textOf(nodes).includes(name==='dissolve'?'结果待核对':'网络超时'));if(name==='dissolve')assert.ok(commands(nodes).includes('/我的宗门'));}}
 finally{state.transportError=false;}
});
