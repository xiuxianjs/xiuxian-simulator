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
 assert.ok(preview.sections[0].lines.includes('生命：8,405 → 15,213（+6,808）'));
 assert.ok(preview.sections[0].lines.includes('消耗：矿石精华 399 · 灵石 224,100'));
 assert.equal(preview.sections[0].actions[0].command,'/确认升级装备 '+ref);
 const done=upgradeBubble(decodeUpgrade({...plan,settled:true,reference:undefined}));
 assert.ok(!JSON.stringify(done).includes('/确认升级装备'));
 assert.throws(()=>decodeUpgrade({...plan,items:[]}));
});

test('升级主页、单件取整、全身合计、目标缺口与满级回执',()=>{
 const zero={ore:0,stone:0};
 const row={id:8127,slotName:'头饰',name:'垂旒冠',from:24,to:27,before:[0,0,0,0,14457,1],after:[0,0,0,0,15213,1],fromPercent:72,toPercent:81};
 const base={mode:'max',items:[row],limit:27,realm:'洞虚后期',wallet:{ore:320,stone:200000},remaining:{ore:80,stone:80000},cost:{ore:240,stone:120000},next:zero,gap:zero,refund:zero,steps:3,count:1,settled:false,baseOre:0,totalOre:0,affordable:0,reference:ref};
 const render=overrides=>upgradeBubble(decodeUpgrade({...base,...overrides}));
 const home=render({mode:'home',reference:undefined});
 assert.equal(home.sections[1].title,'头饰 · 垂旒冠 +24');
 assert.deepEqual(home.sections[1].actions.map(a=>a.command),['/升级装备 8127','/升级装备 8127 满']);
 const lines=render({}).sections[0].lines;
 assert.ok(lines.includes('生命：14,457 → 15,213（+756）'));
 assert.ok(lines.includes('速度：1（本次不变）'));
 assert.ok(!lines.some(line=>line.startsWith('物攻')));
 const done=render({settled:true,reference:undefined}).sections[0];
 assert.ok(done.lines.includes('生命：+756'));
 assert.equal(done.actions.length,0);
 const all=render({mode:'all',items:[row,{...row,id:8128,slotName:'武器'}],steps:6,count:2});
 assert.ok(all.sections[0].lines.includes('装备提升：生命 +1,512'));
 const gap=render({steps:0,reference:undefined,next:{ore:240,stone:120000},wallet:{ore:320,stone:80000},gap:{ore:0,stone:40000},affordable:26});
 assert.ok(gap.sections[0].lines.includes('目标：+27'));
 assert.equal(gap.sections[0].actions[0].command,'/升级装备 8127 26');
});

test('背包同名同模板装备按实物编号打开，移出本页后不代选',async()=>{
 const {selectedInstance}=await import('../src/response/storage/newBag/equipments/instance.ts');
 const items=[{id:75,equipmentId:23,name:'星盘'},{id:76,equipmentId:23,name:'星盘'}];
 assert.equal(selectedInstance(items,'/储物袋 装备 武器 2 详情 76'),items[1]);
 assert.equal(selectedInstance(items,'/储物袋 装备 武器 2 详情 77'),null);
 assert.equal(selectedInstance(items,'/储物袋 装备 武器 2'),undefined);
});
