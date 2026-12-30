import { goTestFixture } from './helpers/go-fixture.mjs';
import { createPresentationHarness } from './helpers/framework-presentation.mjs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';


const state = globalThis.__competitionQueryPresentation = { raw: null, sent: [], calls: 0 };
const framework = createPresentationHarness(state);
const bundle = await build({
  stdin: { contents: `export {default as home} from './src/response/guildCompetition/home/res.ts';export {default as candidates} from './src/response/guildCompetition/challengeList/res.ts';export {default as promotion} from './src/response/guildCompetition/checkPromotionTeams/res.ts';export {default as bets} from './src/response/guildCompetition/checkBets/res.ts';export {default as battles} from './src/response/guildCompetition/battleLog/res.ts';export {default as detail} from './src/response/guildCompetition/battleDetail/res.ts';`, resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'esm',
  plugins: [{ name: 'ranking-query-seam', setup(builder) {
    builder.onResolve({ filter: /^alemonjs$/ }, () => ({ path: pathToFileURL(resolve('node_modules/alemonjs/lib/index.js')).href, external: true }));
    builder.onResolve({ filter: /^@src\/(utils\/useMessage|response\/config|response\/robotBusiness)$/ }, args => ({ path: args.path, namespace: 'seam' }));
    builder.onResolve({ filter: /^\.\/client$/ }, () => ({ path: 'client', namespace: 'seam' }));
    builder.onLoad({ filter: /.*/, namespace: 'seam' }, () => ({ contents: `export const selects=['message.create','private.message.create','interaction.create','private.interaction.create'];export const requestBackend=()=>{throw new Error('unexpected game API');};export const writeContext=()=>({});export { useMessage } from 'alemonjs';export const runRobotBusiness=async(e,op,args,decode,next,feedback)=>{const state=globalThis.__competitionQueryPresentation;state.calls++;if(state.transportError){throw new Error('网络超时');}if(state.failure){await feedback(state.raw);return {handled:true};}return {handled:false,data:decode(state.raw,1)};};` }));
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



const output = goTestFixture(['test', './internal/httpapi', '-run', '^TestRobotBusinessCompetitionQueriesScopePhasesFailuresAndReplay$', '-v', '-count=1'], { cwd: fileURLToPath(new URL('../../xiuxian-game-server/', import.meta.url)), encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
const receipts = [...output.matchAll(/ROBOT_COMPETITION_QUERY_RESPONSE=([^|]+)\|player\|(.+)/g)].map(m => ({ op: m[1], result: JSON.parse(m[2]).data }));

const rows = op => receipts.filter(r => r.op === `competition.${op}` && r.result.success).map(r => r.result.data);
test('competition home preserves schedule, no-guild state and phase-driven original actions', async () => {
  for (const data of rows('home')) {
    const nodes = await render('home', '/宗门大比', data), text = textOf(nodes), buttons = commands(nodes), v = data.view;
    assert.ok(text.includes(`当前阶段：${v.phaseName}`));
    for (const label of ['报名', '淘汰赛', '晋级赛', '结算']) assert.ok(text.includes(label));
    assert.deepEqual(buttons.slice(-5),['/我','/属性面板','/查看主线','/我的活动','/商店']);
    assert.ok(buttons.includes('/宗门大比'));
    if (!data.hasGuild) {assert.ok(text.includes('你还未加入宗门'));assert.ok(buttons.includes('/宗门列表'));continue;}
    assert.ok(buttons.includes('/我的宗门'));
    assert.ok(text.includes('#'+data.guildId));
    if (data.previousSeason) {assert.ok(text.includes(`上一届（${data.previousSeason.competitionId}）：${data.previousSeason.message}`));assert.ok(text.includes('下一届赛程'));}
    assert.ok(text.includes(`${data.guildName}（等级${data.guildLevel}）`));
    assert.equal(buttons.includes('/宗门大比报名'), v.canApply);
    assert.equal(buttons.includes('/查看晋级赛队伍'), v.showPromotionTeams);
    assert.ok(buttons.includes('/宗门大比战斗记录 1')); assert.ok(buttons.includes('/查看押注记录'));
    if (v.showKnockout && data.knockoutInfo) assert.ok(text.includes(`当前积分：${data.knockoutInfo.score}，剩余挑战次数：${data.knockoutInfo.remain}`));
    if (v.showRoster && data.roster) {
      for (const slot of data.roster.slots.filter(Boolean)) {
        assert.ok(text.includes(`${slot.position} ${slot.name}`)); assert.ok(buttons.includes(`/查看信息 ${slot.userId}`));
        assert.equal(buttons.includes(`/调整宗门大比位置 ${slot.position} ${slot.position + 1}`), slot.canMoveDown);
      }
    }
  }
});
test('candidate list retains fixed display slots, empty state and challenge buttons in each quote', async () => {
  for (const data of rows('candidates')) {
    const nodes = await render('candidates', '/可挑战宗门列表', data), text = textOf(nodes), buttons = commands(nodes);
    assert.ok(text.includes(`积分：${data.score} · 剩余挑战次数：${data.remaining}`));
    if (!data.candidates.length) assert.ok(text.includes('暂无可挑战宗门'));
    for (const c of data.candidates) {
      assert.ok(text.includes(`${c.guildName}`)); assert.equal(buttons.includes(`/挑战宗门 ${c.guildId}`),data.remaining>0);assert.ok(text.includes("#"+c.guildId));
      for (const slot of c.slots.filter(Boolean)) assert.ok(text.includes(`${slot.position}.${slot.name}`));
    }
  }
});
test('晋级赛按服务端顺序展示排名、宗门编号、胜场和状态', async () => {
  for (const data of rows('promotion-teams')) {
    const nodes = await render('promotion', '/查看晋级赛队伍', data);
    assert.ok(textOf(nodes).includes('晋级赛尚未开放'));
    assert.ok(!textOf(nodes).includes('暂无晋级赛队伍'));
    const teams = [{...data.teams[0],rank:1,wins:3,statusName:'冠军'}, {...data.teams[0],guildId:9,guildName:'青云',rank:0,wins:0,statusName:'晋级赛中'}];
    const open = await render('promotion','/查看晋级赛队伍',{...data,open:true,phaseName:'晋级赛',teams});
    const text = textOf(open);
    assert.ok(text.indexOf(teams[0].guildName) < text.indexOf('青云'));
    for (const value of ['第1名','胜场3','冠军','排名待定','胜场0','晋级赛中','#9']) assert.ok(text.includes(value),value);
    assert.ok(commands(open).includes('/查看晋级赛队伍') && commands(open).includes('/宗门大比'));
    assert.deepEqual(commands(open).slice(-5),['/我','/属性面板','/查看主线','/我的活动','/商店']);
    const empty = await render('promotion','/查看晋级赛队伍',{...data,open:true,phaseName:'晋级赛',teams:[]});
    assert.ok(textOf(empty).includes('暂无晋级赛队伍'));
    assert.ok(commands(empty).includes('/查看晋级赛队伍'));
  }
});
test('bets retain identity scope, empty state, amounts, odds and all original status labels', async () => {
  const statuses = ['未结算', '✅已中奖', '❌未中奖'];
  for (const data of rows('bets')) {
    const text = textOf(await render('bets', '/查看押注记录', data));
    if (!data.bets.length) assert.ok(text.includes(data.materialized?'暂无押注记录':'本期赛程未开放'));
    for (const b of data.bets) {assert.ok(text.includes(`押注：${b.betAmount}灵石 · 赔率：${b.odds.toFixed(2)}`));assert.ok(text.includes(`状态：${statuses[b.status] ?? `未知(${b.status})`}`));}
  }
});
test('battle records preserve membership, participation, empty/overflow states and five-row presentation', async () => {
  for (const data of rows('battles')) {
    const nodes = await render('battles', '/宗门大比战斗记录 1', data), text = textOf(nodes), buttons = commands(nodes);
    if (!data.hasGuild) {assert.ok(text.includes('你还未加入宗门'));continue;}
    if (!data.hasTeams) {assert.ok(text.includes('暂无宗门大比参赛记录'));continue;}
    if (!data.records.length) {assert.ok(text.includes('暂无战斗记录'));continue;}
    for (const r of data.records) {assert.ok(text.includes(`VS ${r.opponentName ?? `队伍${r.opponentTeamId}`} ${r.isWin ? '✅' : '❌'}`));assert.ok(text.includes(r.stage === 1 ? '淘汰赛' : r.stage === 2 ? '晋级赛' : `未知(${r.stage})`));assert.ok(buttons.includes(`/宗门大比战斗详情 ${r.id}`));}
  }
});
test('battle details retain names, result, original list navigation and no invented memory link', async () => {
  for (const data of rows('battle-detail')) {
    const nodes = await render('detail', '/宗门大比战斗详情 1', data), text = textOf(nodes);
    for (const value of [`阶段：${data.stageName}`, `对阵：${data.attackerName} VS ${data.defenderName}`, `胜者：${data.winnerName}`]) assert.ok(text.includes(value));
    assert.ok(commands(nodes).includes('/宗门大比战斗记录 1'));
    assert.ok(!commands(nodes).some(c => c.startsWith('/查看战斗过程')));
    assert.ok(text.includes('青竹') && text.includes('玄风'));
    assert.ok(text.includes('#'+data.attackerGuildId) && text.includes('#'+data.defenderGuildId));
    assert.deepEqual(commands(nodes).slice(-5),['/我','/属性面板','/查看主线','/我的活动','/商店']);
  }
});
test('all six entries retain original failure behavior and stop after one transport attempt', async () => {
  const names = {home:'home', candidates:'candidates', 'promotion-teams':'promotion', bets:'bets', battles:'battles', 'battle-detail':'detail'};
  const command = name => name === 'battles' ? '/宗门大比战斗记录 1' : name === 'detail' ? '/宗门大比战斗详情 1' : '/宗门大比';
  for (const {op, result: row} of receipts.filter(r => !r.result.success)) {
    const name = names[op.slice('competition.'.length)], reply = row.middleware.replies.at(-1);
    assert.ok(textOf(await render(name, command(name), reply, true)).includes(name === 'bets' ? '加载失败' : name === 'detail' && reply.text === 'record not found' ? '记录失效' : name === 'promotion' && reply.text === 'record not found' ? '赛程未开放' : reply.text));
  }
  state.transportError = true;
  try {
    for (const name of Object.values(names)) assert.ok(textOf(await render(name, command(name), {})).includes(name === 'bets' ? '加载失败' : '网络超时'));
  } finally {state.transportError=false;}
});

test('挑战次数耗尽时只保留查询和返回入口', async()=>{
 const data=rows('candidates').find(d=>d.candidates.length);
 const nodes=await render('candidates','/可挑战宗门列表',{...data,remaining:0});
 assert.ok(textOf(nodes).includes('本期挑战次数已用完'));
 assert.ok(!commands(nodes).some(c=>c.startsWith('/挑战宗门 ')));
 assert.ok(commands(nodes).includes('/宗门大比'));
 assert.deepEqual(commands(nodes).slice(-5),['/我','/属性面板','/查看主线','/我的活动','/商店']);
});

test('战斗详情仅在服务端提供战报时展示链接',async()=>{
 const data=rows('battle-detail')[0];
 const nodes=await render('detail','/宗门大比战斗详情 1',{...data,battleLogId:'guild-competition_example'});
 assert.ok(commands(nodes).includes('/查看战斗过程 guild-competition_example'));
 assert.ok(commands(nodes).includes('/宗门大比'));
 const failed=await render('detail','/宗门大比战斗详情 1',{text:'网络超时'},true);
 assert.ok(textOf(failed).includes('加载失败'));
 assert.ok(commands(failed).includes('/宗门大比战斗记录 1'));
});

test('空场退款和查询异常分别展示，旧记录不丢失',async()=>{
 const data=rows('bets').find(d=>d.bets.length);
 const nodes=await render('bets','/查看押注记录',{...data,bets:data.bets.map(b=>({...b,status:3,winAmount:0}))});
 assert.ok(textOf(nodes).includes('本金已退还'));
 assert.ok(!textOf(nodes).includes('中奖金额'));
 assert.ok(commands(nodes).includes('/查看押注记录'));
 assert.ok(commands(nodes).includes('/宗门大比'));
});
