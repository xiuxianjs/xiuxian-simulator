import { goTestFixture } from './helpers/go-fixture.mjs';
import { createPresentationHarness } from './helpers/framework-presentation.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import { logger } from 'alemonjs';
logger.error=()=>{};
const state=globalThis.__securityCenter={};
const framework = createPresentationHarness(state);
const output=goTestFixture(['test','./internal/httpapi','-run','^TestRobotBusinessSecurityCenter','-v','-count=1'], {cwd:fileURLToPath(new URL('../../xiuxian-game-server/',import.meta.url)),encoding:'utf8',maxBuffer:64*1024*1024});
const rows=[...output.matchAll(/ROBOT_SECURITY_CENTER=(.+)/g)].map(m=>JSON.parse(m[1]));assert.equal(rows.length,18);
const bundle=await build({stdin:{resolveDir:process.cwd(),contents:`export {default as current} from './src/response/emailSecurity/securityCenter.ts';`},bundle:true,write:false,platform:'node',format:'esm',plugins:[{name:'catalog',setup(b){
 b.onResolve({filter:/^alemonjs$/},()=>({path:pathToFileURL(resolve('node_modules/alemonjs/lib/index.js')).href,external:true}));
 b.onResolve({filter:/^@src\/(utils\/useMessage|response\/(config|robotBusiness))$/},a=>({path:a.path,namespace:'seam'}));
 b.onLoad({filter:/.*/,namespace:'seam'},()=>({contents:`
 export const selects=['message.create','private.message.create','interaction.create','private.interaction.create'];
 export class BackendAPIError extends Error {};
 export const writeContext=()=>({});
 export { useMessage } from 'alemonjs';
 export const runRobotBusiness=async(e,operation,args,decode,next,feedback)=>{const s=globalThis.__securityCenter;s.calls.push({operation,args});if(s.row.transport)throw new Error('query failed');const r=s.row.result;if(r.success&&r.branch==='middleware'){e.__res=r;next();return{handled:true}}if(!r.success){await feedback(r.middleware.replies.at(-1));return{handled:true}}return{handled:false,data:decode(r.data,1)}};
 `}));
}}]});
const handlers=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
async function run(row){
 Object.assign(state,{row,sent:[],calls:[],next:0});
 const e={name:row.private?'private.message.create':'message.create',UserId:'player',uid:1,MessageId:'catalog',MessageText:'/安全中心',isPrivate:row.private};
 await framework.run(handlers.current, e, ()=>state.next++);await new Promise(resolve=>setImmediate(resolve));return state.sent;
}
test('security center only presents password and temporary login actions', async () => {
 for (const row of rows.filter(row => row.state !== 'muted')) {
  await run(row);
  const result = framework.result;
  assert.deepEqual(state.calls, [{operation: 'account.security-center', args: row.arguments}]);
  assert.equal(state.next, 0);
  assert.equal(result.messages.length, 1);
  const message = result.messages[0];
  assert.equal(result.actions[message.actionIndex].results[0].data.id, 'receipt-1');
  assert.doesNotMatch(message.text, /邮箱|验证码|更换账号/);
  assert.ok(message.commands.every(command => !/邮箱|更换账号|验证/.test(command)));
  if (!row.private) {
   assert.match(message.text, /仅限私聊/);
   assert.deepEqual(message.commands,[]);
  } else {
   assert.ok(message.commands.includes('/更多'));
   if (row.result.success) {
    assert.ok(message.commands.includes('/登录'));
    assert.ok(message.commands.some(command => command.trim() === '/设置密码'));
    assert.match(message.text, /账号已识别/);
    assert.match(message.text, new RegExp('固定密码：'+(row.result.data.hasPassword?'已设置':'未设置')));
    assert.match(message.text, new RegExp(row.result.data.hasPassword?'修改密码':'设置密码'));
    assert.match(message.text, /有效期：30 分钟/);
   } else {
    assert.match(message.text, /账号资料暂时无法读取/);
    assert.ok(message.commands.includes('/安全中心'));
    assert.ok(!message.commands.includes('/登录'));
    assert.ok(!message.commands.some(command => command.startsWith('/设置密码')));
   }
  }
 }
});

test('security center still handles invalid data, transport errors and middleware', async () => {
 for (const row of rows.filter(row => row.state === 'muted')) {
  await run(row);
  assert.equal(state.calls.length, 1);
  assert.equal(state.sent.length, 0);
  assert.equal(state.next, 1);
 }
 const ready = rows.find(row => row.state === 'bound' && row.private);
 for (const transport of [false, true]) {
  await run({...ready, transport, result: {...ready.result, data: {}}});
  assert.equal(state.calls.length, 1);
  assert.equal(state.sent.length, 1);
  assert.equal(state.next, 0);
  const message = framework.result.messages[0];
  assert.match(message.text, /账号资料暂时无法读取/);
  assert.ok(message.commands.includes('/安全中心'));
  assert.ok(!message.commands.includes('/登录'));
  assert.ok(message.commands.includes('/更多'));
 }
});
