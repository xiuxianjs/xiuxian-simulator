import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewTarget, startReview, reviewProgress } from "../../lib/agent-play/cultivation-review.js";
import { forecastDungeon, forecastFacts } from '../../lib/agent-play/meditation-forecast.js';

const sample = {
  start: '2026-12-26T00:00:00+08:00',
  active: false,
  routes: [[30,120,720,6],[7,8,56,7],[7,120,168,2],[30,8,240,30]].map(
    ([days,sessionHours,hours,settlements]) => ({days,sessionHours,hours,settlements,experience:1,qi:0,capped:true})
  )
};

test('forecast projects only verified fields and keeps unknown distinct from zero', () => {
  const result = forecastFacts({...sample, playerId: 'private'});
  assert.match(result.七天,/56小时.*修为\+1到顶.*真气\+0.*168小时/u);
  assert.match(result.三十天,/240小时.*720小时/u);
  assert.doesNotMatch(JSON.stringify(result), /private/);
  const active = forecastFacts({...sample, active:true});
  assert.equal(active.七天,'未知');
  assert.equal(active.三十天,'未知');
});

test('forecast rejects missing, duplicate and malformed observations', () => {
  const [first,...rest] = sample.routes;
  for (const routes of [rest,[...rest,rest[0]],...[{qi:-1},{experience:null},{experience:1.2},{capped:0},{settlements:5},{hours:719}]
    .map(change=>[{...first,...change},...rest])]) {
    assert.throws(()=>forecastFacts({...sample,routes}));
  }
});

test('cross-activity forecast requires an unambiguous explicit dungeon',()=>{
  assert.equal(forecastDungeon('对比打坐和秘境 #42，7天和30天'),42);
  assert.equal(forecastDungeon('打坐收益'),undefined);
  for(const text of ['打坐和秘境8小时','探索秘境#0','秘境#1和秘境#2','秘境#12.5','秘境#2147483648','不要探索秘境#1'])assert.equal(forecastDungeon(text),null);
});

test('compare equal daily windows and never substitute another dungeon or the continuous route',()=>{
  const exploration={status:'projected',dungeonId:42,routes:[7,30].map(days=>({days,hours:days*8,experience:days,mentalReserved:48*days,baseStone:50*days,capped:false}))};
  const compare=(patch={})=>forecastFacts({...sample,exploration:{...exploration,...patch}},42);
  const result=compare();
  assert.match(result.七天,/56小时.*探索修为\+7.*基础灵石\+350.*预扣精力336/);
  assert.match(result.三十天,/240小时.*探索修为\+30.*预扣精力1440/);
  assert.ok(Object.values(result).every(v=>v.length<=100));
  assert.doesNotMatch(JSON.stringify(result),/连续|168小时|720小时|零消费/);
  assert.equal(forecastFacts(sample,42).七天,'未知');
  for(const status of ['active','unavailable'])assert.equal(compare({status,routes:undefined}).三十天,'未知');
  assert.throws(()=>compare({dungeonId:43}));
  const [seven,month]=exploration.routes;
  for(const patch of [{days:30},{hours:168},{experience:null},{mentalReserved:-1},{baseStone:1.1},{capped:1}])assert.throws(()=>compare({routes:[{...seven,...patch},month]}));
});


test('only explicit seven-day observations can freeze the next reset forecast', () => {
  assert.equal(reviewTarget('/目标跟进 观察 打坐复盘 7天').dungeon, 0);
  assert.equal(reviewTarget('/目标跟进 观察 秘境#2复盘 7天').dungeon, 2);
  for (const text of ['观察 秘境复盘 7天','观察 打坐复盘 30天','开启 打坐复盘 7天','观察 打坐复盘 7天 加速']) {
    assert.equal(reviewTarget('/目标跟进 ' + text), undefined);
  }
  const empty = { series: '', previous: '', buckets: null, meditating: false, exploring: 0 };
  const now = Date.parse(sample.start)-60000;
  assert.throws(() => startReview(sample,0,undefined,'',now));
  assert.throws(() => startReview(sample,0,{...empty,meditating:true},'',now));
  assert.throws(() => startReview(sample,0,empty,'',now+60000));
  const base = startReview(sample,0,empty,'legacy',now);
  assert.equal(base.target,1);
  assert.match(reviewProgress(base,empty,'legacy',base.start).summary,/实收未知/u);
  assert.match(reviewProgress(base,empty,'changed',base.start).summary,/记录不连续/u);
});

test('review counts credited zero, excludes both outside dates, and refuses missing evidence', () => {
  const start = Date.parse(sample.start);
  const end = start + 7*86400000;
  const base = { dungeon:0, start, target:300, series:'', revision:'legacy' };
  const row = { day:sample.start, dungeon:0, count:1, minutes:480, experience:0 };
  const data = { series:'a', previous:'legacy', meditating:false, exploring:0, from:new Date(start-86400000).toISOString(),
    buckets:[row,{...row,day:new Date(end).toISOString(),experience:10},{...row,day:new Date(start-86400000).toISOString(),experience:90}] };
  const result = reviewProgress(base,data,'v2',end);
  assert.equal(result.done,true);
  assert.equal(result.benchmark.actual,0);
  assert.equal(result.benchmark.check,'unknown');
  assert.equal(reviewProgress(base,data,'v2',end-1).benchmark.actual,undefined);
  assert.equal(reviewProgress({...base,series:'old'},data,'v2',end).benchmark.actual,undefined);
  assert.equal(reviewProgress(base,{...data,meditating:true},'v2',end).benchmark.actual,undefined);
  assert.equal(reviewProgress(base,{...data,buckets:[{...row,dungeon:2}]},'v2',end).benchmark.actual,undefined);
  assert.match(result.summary,/实收修为\+0.*较预测-300/u);
  assert.doesNotMatch(reviewProgress(base,data,'v2',end-1).summary,/较预测/u);
  assert.match(reviewProgress({...base,series:'old'},data,'v2',end).summary,/实收未知/u);
  assert.match(reviewProgress(base,{...data,previous:'different'},'v2',end).summary,/实收未知/u);
  assert.throws(() => reviewProgress(base,{...data,buckets:[row,row]},'v2',end));
  assert.throws(() => reviewProgress(base,{...data,buckets:[{...row,experience:-1}]},'v2',end));
});

test('review recommends only evidence-backed changes and releases stale cap advice', () => {
  const start = Date.parse(sample.start);
  const base = { dungeon:0, start, target:300, series:'a', revision:'prior' };
  const row = { day:sample.start, dungeon:0, count:1, minutes:240, experience:5 };
  const data = { series:'a', previous:'prior', meditating:false, exploring:0, from:sample.start };
  const report = (days, buckets, meditating=false) =>
    reviewProgress(base,{...data, buckets, meditating},'revision',start + days * 86400000);
  assert.doesNotMatch(report(0,[row]).summary,/少240/u);
  assert.match(report(1,[row]).summary,/少240分钟/u);
  assert.doesNotMatch(report(2,[row]).summary,/较计划少/u);
  const cap = { ...row, atCap:true };
  assert.match(report(1,[cap]).next,/暂缓追加/u);
  assert.match(report(1,[cap],true).next,/等待结算/u);
  assert.doesNotMatch(report(2,[{...row,day:new Date(start+86400000).toISOString()},cap]).next,/暂缓追加/u);
  assert.doesNotMatch(report(1,[{...row,dungeon:2,atCap:true,passExpired:true}]).summary,/通行证|触及/u);
  assert.throws(() => report(1,[{...row,atCap:'yes'}]));
});
