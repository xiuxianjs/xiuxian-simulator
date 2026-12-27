import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyFeature } from '../../src/analytics/classifier';
import { soulArtifactActions } from '../../src/response/soulArtifact/capabilities';

test('本命物各升级用量只出现一次', () => {
 for (const n of [1,4,5,6]) {
 const actions = soulArtifactActions([{kind:'upgradeLevel',available:true,maxLevels:n}] as Parameters<typeof soulArtifactActions>[0]);
 assert.deepEqual(actions.map(x=>x.command), ['/本命物升级', ...(n>5?['/本命物升级 5']:[]), ...(n>1?[`/本命物升级 ${n}`]:[])]);
 }
});

test('查询、单领和批领不会被合并为相同事件',()=>{
 for (const [query,cmd] of [['礼包奖励','领取礼包奖励'],['周周返利','周周返利领取'],['新人返利','新人返利领取'],['新人任务','新人任务领取']]) {
 const names=[query,cmd+' 1',cmd+' 全部'].map(text=>classifyFeature('/'+text)?.feature_name);
 assert.ok(names.every(Boolean));
 assert.equal(new Set(names).size,3);
 }
});
