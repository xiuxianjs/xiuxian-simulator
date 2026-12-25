import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastFacts } from '../../lib/agent-play/meditation-forecast.js';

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
