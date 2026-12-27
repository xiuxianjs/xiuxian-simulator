import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());
const record = { id:31, teamId:19, leaderUserId:12, battleMode:'mainline', targetLabel:'主线 7-3', battleResult:'win', participantCount:2, battleLogId:'battle-31', settledAt:'2026-12-18T08:30:00Z' };
const member = { userId:12, userName:'青云', isLeader:true, position:1, rewardSnapshot:{ expGained:17, spiritStoneGained:9, spiritCostPaid:10 } };
const detail = { ...record, startedAt:'2026-12-18T08:29:00Z', members:[member,{userId:18,userName:'白露',isLeader:false,position:3,rewardSnapshot:null}] };

test('队伍历史列表保留分页，逐条详情使用记录编号，区分空页和失败', async t => {
  let data: unknown;
  const {app,requests}=await gameFixture(t, request=>businessEnvelope(request.bid,data));
  await app.mount({responseRouter:app.run(createGameRouter).router});
  const cases = [
    ['/队伍战斗记录 2',{ items:[record,{...record,id:32,battleResult:'lose',targetLabel:'秘境 灵溪',battleMode:'dungeon'}], total:12,page:2,totalPages:3 }, ['主线 7-3 #31','秘境 灵溪 #32','结果：胜利','结果：失败','结算时间：2026-12-18 16:30:00','当时队长编号：12'], ['/队伍战斗详情 31 p2','/队伍战斗详情 32 p2','/队伍战斗记录 1','/队伍战斗记录 3']],
    ['/队伍战斗记录 3',{items:[],total:1,page:3,totalPages:1},['本页暂无队伍战斗记录'],['/队伍战斗记录 1']],
    ['/队伍战斗记录',{items:[],total:0,page:1,totalPages:0},['暂无队伍战斗记录'],[]],
    ['/队伍战斗记录 2',{},['加载失败'],['/队伍战斗记录 2']],
    ['/队伍战斗记录 2',{items:[record],total:12,page:1,totalPages:3},['加载失败'],['/队伍战斗记录 2']]
  ] as const;
  for(const [cmd,raw,texts,commands] of cases) for(const priv of [false,true]) {
    data=raw;
    const event=priv?app.events.privateMessage({text:cmd,platform:'qq-bot'}):app.events.groupMessage({text:cmd,platform:'qq-bot'});
    const result=await app.dispatch(event);
    assert.deepEqual(result.errors,[]);
    assert.equal(result.messages.length,1);
    const view=inspectMessage(result.messages[0].nodes);
    for(const text of texts) assert.ok(view.text.includes(text),view.text);
    for(const action of commands) assert.ok(view.commands.includes(action),action);
    assert.ok(view.commands.includes('/我的队伍'));
    assert.deepEqual(view.commands.slice(-5),globalNavigationCommands);
    assert.ok(!view.commands.some(command=>command.startsWith('/查看战斗过程')));
    if(!commands.some(command=>command==='/队伍战斗详情 31 p2')) assert.ok(!view.commands.some(command=>command.startsWith('/队伍战斗详情')));
  }
  assert.equal(requests.length,cases.length*2);
});

test('队伍详情使用历史成员、奖励快照、原战报与五键，失效及拒绝不泄露资料', async t => {
  let data: unknown;
  const {app,requests}=await gameFixture(t, request=>businessEnvelope(request.bid,data));
  await app.mount({responseRouter:app.run(createGameRouter).router});
  const cases = [
    [detail,['主线 7-3 #31','结果：胜利','青云 #12 · 当时队长','白露 #18 · 参战队员','出战位置：3 号位','修为：+17','灵石：+9','精力消耗：10','暂无个人奖励记录','开始时间：2026-12-18 16:29:00'],true],
    [{...detail,battleLogId:null,battleResult:'flee'},['结果：逃跑','暂无可查看的战斗日志'],false],
    [{...detail,battleLogId:null,battleResult:'pending'},['结果待核对'],false],
    [{...detail,battleLogId:null,members:[{...member,rewardSnapshot:{expGained:'bad'}}]},['奖励数据待核对'],false],
    [{found:false},['记录不存在'],false],
    [{error:'你无权查看该队伍战斗记录'},['你无权查看该队伍战斗记录'],false],
    [{error:'内部诊断占位词'},['加载失败'],false],
    [{...detail,id:32},['加载失败'],false],
    [{},['加载失败'],false]
  ] as const;
  for(const [raw,texts,hasLog] of cases) for(const priv of [true,false]) {
    data=raw;
    const event=priv?app.events.privateMessage({text:'/队伍战斗详情 31',platform:'qq-bot'}):app.events.groupMessage({text:'/队伍战斗详情 31',platform:'qq-bot'});
    const result=await app.dispatch(event);
    assert.deepEqual(result.errors,[]);
    assert.equal(result.messages.length,1);
    const message=result.messages[0];
    const view=inspectMessage(message.nodes);
    for(const text of texts) assert.ok(view.text.includes(text),view.text);
    assert.ok(view.commands.includes('/我的队伍'));
    assert.ok(view.commands.includes('/队伍战斗记录'));
    assert.deepEqual(view.commands.slice(-5),globalNavigationCommands);
    assert.equal(view.commands.includes('/查看战斗过程 battle-31'),hasLog);
    const nodes=message.nodes.flatMap(node=>node.type==='BT.group'?node.value.flatMap(row=>row.value):[]);
    const memory=nodes.find(node=>node.value==='战斗回忆');
    assert.equal(Boolean(memory),hasLog);
    if(memory) assert.match(memory.options?.data ?? '',/\/components\/battle-memory\/battle-31$/);
    assert.doesNotMatch(view.text,/内部诊断占位词/);
    if('found' in raw || 'error' in raw || ('id' in raw && raw.id===32)) assert.doesNotMatch(view.text,/青云|白露|battle-31/);
  }
  assert.equal(requests.length,cases.length*2);
});

test('队伍战斗详情正常、失效或异常均回来源页，重试保留页码', async t => {
  let data: unknown;
  const { app } = await gameFixture(t, request => {
    assert.deepEqual(request.body.arguments, { recordId: '31' });
    return businessEnvelope(request.bid, data);
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (data of [detail, { found: false }, {}]) {
    const text = '/队伍战斗详情 31 p2';
    const result = await app.dispatch(app.events.groupMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(view.commands.includes('/队伍战斗记录 2'));
    assert.ok(!view.commands.includes('/队伍战斗记录'));
    if (data === detail) assert.match(view.text, /青云/);
    else if (!view.text.includes('记录不存在')) assert.ok(view.commands.includes(text));
  }
});
