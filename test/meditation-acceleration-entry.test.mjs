import { createPresentationHarness } from './helpers/framework-presentation.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';


const state = globalThis.__meditationEntry = { sent: [], calls: [], data: {} };
const framework = createPresentationHarness(state, { capture: 'payload' });
const bundle = await build({
  stdin: { contents: "export {default as start} from './src/response/meditation/start/res.ts';export {default as end} from './src/response/meditation/end/res.ts';", resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'esm',
  plugins: [{ name: 'meditation-entry', setup(builder) {
    builder.onResolve({ filter: /^alemonjs$/ }, () => ({ path: pathToFileURL(resolve('node_modules/alemonjs/lib/index.js')).href, external: true }));
    builder.onResolve({ filter: /^@src\/utils\/messageHelper$/ }, () => ({ path: resolve('src/utils/messageHelper.ts') }));
    builder.onResolve({ filter: /^@src\/(api$|api\/bot\/meditation$|utils\/(messageHelper|useMessage)$|response\/(config|finalBusiness)$|response-apps\/meditation\/(start|end)\/app$)/ }, a => ({ path: a.path, namespace: 'seam' }));
    builder.onResolve({ filter: /^[^./]/ }, a => a.path.startsWith('@src/') ? undefined : ({ path: import.meta.resolve(a.path), external: true }));
    builder.onLoad({ filter: /.*/, namespace: 'seam' }, () => ({ contents: `
      export const selects=['message.create','private.message.create','interaction.create','private.interaction.create'];
      export const createBackendRequestContext=()=>({});
      export const parseMeditationBoostOptions=x=>x,parseMeditationStartBubble=x=>x,parseMeditationEndBubble=x=>x;
      export const FormatGui=p=>({...p,content:p.content.value});
      export { useMessage } from 'alemonjs';
      export const loadFinalBusiness=async(e,next,op,args)=>{globalThis.__meditationEntry.calls.push({op,args});return {handled:false,load:async()=>globalThis.__meditationEntry.data}};
      export default async function App(p){return {code:'OK',data:await p.load()}}
    ` }));
  } }]
});
const h = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
function buttons(value) {
  if (!value || typeof value !== 'object') return [];
  return [ ...(value.type === 'MD.button' ? [value] : []), ...Object.values(value).flatMap(buttons) ];
}
async function render(handler, text, data, isPrivate = false) {
  state.sent = []; state.calls = []; state.data = data;
  const event = { name: 'message.create', UserId: 'player', uid: 1, MessageText: text, isPrivate };
  await framework.run(h[handler], event, () => {});
  const message = framework.result.messages[0];
  const title = message.nodes.filter(node => node.type === 'Markdown').flatMap(node => node.value).find(node => node.type === 'MD.bold')?.value;
  return { content: message.nodes, title };
}

for (const command of ['/闭关加速','/打坐加速','/闭关 灵石 8']) {
 test(`${command} displays one setting instead of selling time`,async()=>{
  const page=await render('start',command,{enabled:true,autoEnabled:false,multiplier:1.5,pricePerInterval:25});
  assert.deepEqual(state.calls,[{op:'meditation.boost-options',args:{}}]);
  assert.deepEqual(buttons(page.content).map(b=>b.options.data),['/配置闭关自动加速 开启','/闭关','/我的设置']);
  const text=JSON.stringify(page.content);
  assert.ok(text.includes('每个有效的 15 分钟周期 25 灵石，出关时扣除'));
  assert.ok(!text.includes('预付'));
 });
}
for (const isPrivate of [false,true]) {
 test(`approved progress bubble uses actual bonuses and one claim action (${isPrivate})`,async()=>{
  const page=await render('start','/闭关',{
   success:true,alreadyMeditating:true,elapsedText:'3小时44分钟',insightChanceText:'感悟概率 27.5%',expSoFar:87,qiSoFar:21,
   bonusLines:['金手指：修为+10% · 真气+30%（修饰提示）','灵根：修为+20%'],
   summary:{baseExperience:40,bonusExperience:47,totalExperience:87,totalQi:21,boostCost:350,effects:[
    '「权益」金手指：修为 +10% · 真气 +30%','「灵根」修为 +20%','「加速」灵石：修为与真气效率 ×1.5 · 计费 3小时30分钟'
   ]},
   boost:{enabled:true,multiplier:1.5,estimatedCharge:350,reservedStone:0,billingMode:'settlement'}
  },isPrivate);
  assert.equal(page.title,'闭关中 · 灵石加速');
  const text=JSON.stringify(page.content);
  for(const line of ['已修炼 3小时44分钟 · 感悟概率 27.5%','预计基础修为：40','预计加成修为：47','预计累计修为：87','预计累计真气：21','本轮加成','「权益」金手指：修为 +10% · 真气 +30%','「灵根」修为 +20%','计费 3小时30分钟','预计加速费用：350 灵石'])assert.ok(text.includes(line),line);
  for(const removed of ['预付','预算','退款','最长','金手指可强化','当前可领取','修饰提示'])assert.ok(!text.includes(removed),removed);
  assert.deepEqual(buttons(page.content).map(b=>b.options.data),['/出关']);
  assert.ok(!framework.result.messages[0].commands.includes('/闭关加速'));
 });
}
test('ordinary progress never advertises inactive bonuses',async()=>{
 const page=await render('start','/闭关',{success:true,elapsedText:'0小时0分钟',qiSoFar:0,expSoFar:0,bonusLines:[],bonusLine:'金手指可强化闭关'});
 assert.equal(page.title,'闭关中');
 assert.ok(!JSON.stringify(page.content).includes('金手指'));
 assert.deepEqual(state.calls,[{op:'meditation.start',args:{bubbleOnly:true,boostHours:0}}]);
});
test('exit displays credited rewards and actual cost, with legacy refund only when needed',async()=>{
 for(const refund of [0,450]){
  const page=await render('end','/出关',{success:true,elapsedText:'3小时44分钟',qiGained:21,expGained:100,creditedExperience:87,bonusLines:['金手指：修为+10% · 真气+30%'],boost:{consumedStone:350,refundedStone:refund}});
  const text=JSON.stringify(page.content);
  assert.ok(text.includes('累计修为：87'));
  assert.ok(text.includes('累计真气：21'));
  assert.ok(text.includes('加速费用：350 灵石'));
  assert.ok(!text.includes('闭关符箓'));
  assert.equal(text.includes('历史预付退回'),refund>0);
  assert.deepEqual(buttons(page.content).map(b=>b.options.data),['/闭关']);
 }
});

for (const isPrivate of [false,true]) {
 test(`eight-hour meditation shows current chance then only the awarded insight (${isPrivate})`,async()=>{
  const progress=await render('start','/闭关',{
   success:true,alreadyMeditating:true,elapsedText:'8小时0分钟',insightChanceText:'感悟概率 50%',expSoFar:200,qiSoFar:32
  },isPrivate);
  const before=JSON.stringify(progress.content);
  assert.ok(before.includes('已修炼 8小时0分钟 · 感悟概率 50%'));
  assert.equal(before.match(/感悟/g)?.length,1);
  assert.deepEqual(buttons(progress.content).map(b=>b.options.data),['/出关']);
  const award='感悟三重·福至心灵，基础修为+5%（已计入10）';
  const settled=await render('end','/出关',{
   success:true,elapsedText:'8小时0分钟',qiGained:32,creditedExperience:210,bonusLines:[award, '灵脉滋养：闭关修为+10%（按出关时宗门占领结算）'],
   talismanUses:[{name:'养元符',consumedUses:12,remainingUses:0,experience:1539}]
  },isPrivate);
  const after=JSON.stringify(settled.content);
  assert.ok(after.includes('累计修为：210'));
  assert.ok(after.includes('感悟三重·福至心灵，基础修为+5% · 修为 +10'));
  assert.ok(after.includes('其中「符箓」养元符：修为 +1539'));
  assert.ok(!after.includes('（'));
  assert.equal(after.match(/感悟/g)?.length,1);
  assert.deepEqual(buttons(settled.content).map(b=>b.options.data),['/闭关']);
 });
}

for (const isPrivate of [false, true]) {
 test(`compact settlement displays credited breakdown and effect rates (${isPrivate})`,async()=>{
  const page=await render('end','/出关',{
   success:true,elapsedText:'115小时25分钟',qiGained:899,totalQi:1045,creditedExperience:206931,
   normalExperienceGained:197472,bonusLines:['聚灵阵 · 生效 10小时45分，额外修为 +551（已计入）'],
   talismanUses:[{name:'养元符',consumedUses:12,remainingUses:0,experience:1539}],
   treasureEffects:[{treasureId:602,name:'玉净瓶',description:'洒落清润灵露',benefits:['额外获得 修为×9459']}],
   summary:{baseExperience:59116,bonusExperience:147815,totalExperience:206931,totalQi:899,boostCost:11550,effects:[
    '「权益」月卡：修为 +10%','「加速」灵石：修为与真气效率 ×1.5 · 计费 115小时30分钟', '「阵法」聚灵阵：基础修为 +10% · 生效 10小时45分钟', '「感悟」一重：基础修为 +3%',
    '「符箓」养元符：基础修为 +25% · 生效 12 小时', '「宝物」玉净瓶：基础修为 +16%'
   ]}
  },isPrivate);
  const text=JSON.stringify(page.content);
  for(const expected of ['基础修为：59116','加成修为：147815','累计修为：206931','累计真气：899','加速费用：11550 灵石',
   '「权益」月卡：修为 +10%','「加速」灵石：修为与真气效率 ×1.5 · 计费 115小时30分钟','「阵法」聚灵阵：基础修为 +10% · 生效 10小时45分钟','「感悟」一重：基础修为 +3%','「符箓」养元符：基础修为 +25% · 生效 12 小时','「宝物」玉净瓶：基础修为 +16%']){
   assert.ok(text.includes(expected),expected);
  }
  assert.doesNotMatch(text,/扣 12 次|剩 0 次|洒落清润灵露|额外获得|197472|1045/);
  assert.deepEqual(buttons(page.content).map(b=>b.options.data),['/闭关']);
 });
}
