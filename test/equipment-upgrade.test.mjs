import test from 'node:test';
import assert from 'node:assert/strict';
import {upgradeCommand,decodeUpgrade,upgradeBubble} from '../src/response/equipment/upgrade/view.ts';
const ref='r1_1_eu_m1_0123456789abcdef01234567';
test('装备升级指令区分目标等级、单件、全身和确认凭据',()=>{
 assert.deepEqual(upgradeCommand('/升级装备'),{mode:'home'});
 assert.deepEqual(upgradeCommand('/升级装备 全身'),{mode:'all'});
 assert.deepEqual(upgradeCommand('升级装备 8127'),{mode:'one',id:8127});
 assert.deepEqual(upgradeCommand('/升级装备 8127 满'),{mode:'max',id:8127});
 assert.deepEqual(upgradeCommand('/升级装备 8127 +27'),{mode:'target',id:8127,target:27});
 assert.deepEqual(upgradeCommand('/确认升级装备 '+ref),{mode:'confirm',reference:ref});
 assert.deepEqual(upgradeCommand('/查询装备回执 '+ref),{mode:'receipt',reference:ref});
 for(const cmd of ['/确认分解装备 '+ref,'/升级装备 0','升级装备 1 0','升级装备 -1','升级装备 1 2 3','/确认升级装备 '+ref+'c'.repeat(45)])assert.equal(upgradeCommand(cmd),null);
});
test('装备升级气泡展示六项与总价，仅预览可确认',()=>{
 const zero={ore:0,stone:0};
 const plan={mode:'max',items:[{id:8127,name:'垂旒冠',from:0,to:27,before:[0,0,0,0,8405,0],after:[0,0,0,0,15213,0],fromPercent:0,toPercent:81}],limit:27,realm:'洞虚后期',wallet:{ore:399,stone:224100},remaining:zero,cost:{ore:399,stone:224100},next:zero,gap:zero,refund:zero,steps:27,count:1,settled:false,baseOre:0,totalOre:0,affordable:0,reference:ref};
 const preview=upgradeBubble(decodeUpgrade(plan));
 assert.ok(preview.sections[0].lines.includes('生命：8,405 → 15,213'));
 assert.ok(preview.sections[0].lines.includes('消耗：矿石精华 399 · 灵石 224,100'));
 assert.equal(preview.sections[0].actions[0].command,'/确认升级装备 '+ref);
 const done=upgradeBubble(decodeUpgrade({...plan,settled:true,reference:undefined}));
 assert.ok(!JSON.stringify(done).includes('/确认升级装备'));
 assert.throws(()=>decodeUpgrade({...plan,items:[]}));
});
