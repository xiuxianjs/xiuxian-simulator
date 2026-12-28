import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import type { GameEvent } from '../../src/types/event';
import { register } from '../../node_modules/@alemonjs/qq-bot/lib/register.js';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { matchesGameCommand } from '../../src/router';
import benefit from '../../src/response/notification/benefit/res';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('群主福利只允许群主操作，群内不展示明细，群内身份变化后撤销登记', async t => {
  const reference = 'r1_1_qb_abcd_0123456789abcdef01234567';
  const { app, requests } = await gameFixture(t, req => {
    const args = req.body.arguments as { action: string };
    return businessEnvelope(req.bid, {
      members:100,registered:11,active:[1,2,3,4,5,6,10],dates:['12-12','12-13','12-14','12-15','12-16','12-17','12-18'],
      limit:1,used:0,remaining:1,nextLimit:3,nextActive:30,nextMembers:300,missingMembers:200,missingActive:20,page:1,pages:3,
      players:[{id:42,name:'青云',active:[true,false,false,false,false,false,true]}],
      ...(args.action==='preview'?{reference,recipient:42,name:'青云',days:30}:{}),
      ...(args.action==='confirm'?{granted:true,recipient:42,days:30,remaining:0}:{}),
      ...(args.action==='confirm'?{granted:true,recipient:42,days:30,remaining:0}:{}),
    });
  });
  for(const text of ['/群主福利','/群主福利 玩家 1','/群主福利 确认 '+reference]){
    assert.ok(app.run(()=>matchesGameCommand({name:'private.message.create',MessageText:text})));
  }
  let role: 'owner' | 'admin' = 'admin';
  const options={platform:'qq-bot',botId:'bot',userId:'sender',text:'/群主福利'};
  app.actions.on('member.info',()=>[{code:ResultCode.Ok,message:'ok',data:{UserId:'sender',Role:role}}]);
  app.actions.on('guild.info',()=>[{code:ResultCode.Ok,message:'ok',data:{GuildId:'group',MemberCount:100}}]);
  async function run(text:string,group=false){
    const event=group?app.events.groupMessage({...options,channelId:'group',text}):app.events.privateMessage({...options,text});
    const r=await app.runHandler(benefit,event);
    assert.deepEqual(r.errors,[]);
    assert.equal(r.messages.length,1);
    const m=r.messages[0];
    assert.equal(r.actions[m.actionIndex].results?.[0].code,ResultCode.Ok);
    return m;
  }
  assert.match((await run('/群主福利',true)).text,/仅当前群主/);
  assert.equal(requests.length,0);
  role='owner';
  const panel=await run('/群主福利',true);
  assert.match(panel.text,/今日活跃：10人/);
  assert.doesNotMatch(panel.text,/青云/);
  const roster=await run('/群主福利 玩家 1');
  assert.match(roster.text,/青云/);
  assert.ok(roster.commands.includes('/群主福利 指定 42'));
  const preview=await run('/群主福利 指定 42');
  assert.ok(preview.commands.includes('/群主福利 确认 '+reference));
  assert.match((await run('/群主福利 确认 '+reference)).text,/已到账/);
  role='admin';
  const grants=requests.filter(r=>r.path.endsWith('/account.group-benefit'));
  assert.equal(grants.length,4);
  assert.equal(grants[0].body.channelId,'group');
  for(const req of grants.slice(1)){
    assert.equal(req.body.channelId,undefined);
    assert.equal((req.body.privateTarget as {scope:string}).scope,'c2c');
    assert.equal((req.body.arguments as {groupId:string}).groupId,'group');
  }
  const before=requests.length;
  assert.match((await run('/群主福利',true)).text,/仅当前群主/);
  assert.match((await run('/群主福利 玩家 1')).text,/请先在要管理/);
  assert.equal(requests.length,before);
});

test('群内登记15分钟内私聊直接确认，不调用受限的 QQ 成员接口或续期', async t => {
  const reference = 'r1_1_qb_abcd_0123456789abcdef01234567';
  const { app, requests } = await gameFixture(t, req => {
    const args = req.body.arguments as { action: string; reference?: string };
    if (args.action === 'confirm') {
      assert.equal(args.reference, reference);
      assert.equal(req.body.channelId, undefined);
      assert.equal((req.body.privateTarget as {scope:string}).scope,'c2c');
      assert.equal((args as {groupId?:string}).groupId, 'source');
    }
    return businessEnvelope(req.bid, {
      members:508,registered:48,active:[9,12,11,9,9,10,10],dates:['12-12','12-13','12-14','12-15','12-16','12-17','12-18'],
      limit:1,used:0,remaining:1,nextLimit:3,nextActive:30,nextMembers:300,missingMembers:0,missingActive:20,page:1,pages:1,
      players:[{id:42,name:'青云',active:[true,false,false,false,false,false,true]}],
      ...(args.action==='preview'?{reference,recipient:42,name:'青云',days:30}:{}),
      ...(args.action==='confirm'?{granted:true,recipient:42,days:30,remaining:0}:{})
    });
  });
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  let queries = 0;
  app.actions.on('member.info',()=>{
    queries++;
    return [{code:ResultCode.Fail,message:'member.info',data:'应用无接口访问权限'}];
  });
  app.actions.on('guild.info',()=>[{code:ResultCode.Ok,message:'ok',data:{GuildId:'source',MemberCount:508}}]);
  const client = new EventEmitter();
  const events: GameEvent[] = [];
  app.run(() => register(client as unknown as Parameters<typeof register>[0], {
    botId: 'denied', bindActions: false,
    cbp: { send: (event: GameEvent) => events.push(event) } as unknown as NonNullable<Parameters<typeof register>[1]>['cbp']
  }));
  let seq = 0;
  async function run(text:string,role?:'owner'|'admin',userId='sender') {
    app.run(() => client.emit(role ? 'GROUP_AT_MESSAGE_CREATE' : 'C2C_MESSAGE_CREATE', {
      id: 'benefit-' + ++seq, content: text, ...(role ? {group_openid:'source'} : {}),
      author: {id:userId, user_openid:userId, ...(role ? {member_openid:userId,member_role:role} : {})}
    }));
    const event = events.shift();
    assert.ok(event);
    const r=await app.runHandler(benefit,event);
    assert.deepEqual(r.errors,[]);
    assert.equal(r.messages.length,1);
    const m=r.messages[0];
    assert.equal(r.actions[m.actionIndex].results?.[0].code,ResultCode.Ok);
    return m;
  }
  assert.match((await run('/群主福利')).text,/请先在要管理/);
  assert.match((await run('/群主福利','owner')).text,/508人/);
  const home=await run('/群主福利');
  assert.ok(home.commands.includes('/群主福利 玩家 1'));
  const roster=await run('/群主福利 玩家 1');
  assert.ok(roster.commands.includes('/群主福利 指定 42'));
  const preview=await run('/群主福利 指定 42');
  const command=preview.commands.find(c=>c.startsWith('/群主福利 确认 '));
  assert.ok(command && command.length<=80);
  assert.equal(command,'/群主福利 确认 '+reference);
  const before=requests.length;
  assert.match((await run(command,undefined,'other')).text,/请先在要管理/);
  assert.equal(requests.length,before);
  now += 899999;
  assert.match((await run(command)).text,/已到账/);
  assert.match((await run(command)).text,/已到账/);
  const after=requests.length;
  now += 1;
  assert.match((await run(command)).text,/请先在要管理/);
  assert.equal(requests.length,after);
  await run('/群主福利','owner');
  await run('/群主福利','owner','newOwner');
  assert.match((await run(command)).text,/请先在要管理/);
  assert.match((await run(command,'owner','newOwner')).text,/请私聊/);
  assert.equal(queries,0);
});

test('私聊分页兼容完整与精简回执，保持名单、名额、发放日期和翻页按钮', async t => {
  const players = [{ id: 42, name: '青云', active: [true, false, false, false, false, false, true] }];
  const dates = ['12-26', '12-27', '12-28', '12-29', '12-30', '12-31', '01-01'];
  const page = { page: 1, pages: 2 };
  const full = {
    members: 100, registered: 8, active: [1, 2, 3, 4, 5, 6, 10], dates, limit: 1, used: 0, remaining: 1,
    nextLimit: 3, nextActive: 30, nextMembers: 300, missingMembers: 200, missingActive: 20, ...page
  };
  let compact = false;
  const { app, requests } = await gameFixture(t, req => {
    const args = req.body.arguments as { action: string; pageOnly?: boolean };
    assert.equal(args.pageOnly, undefined);
    const history = [{ id: 42, date: '2026-01-01' }];
    const data = args.action === 'history'
      ? compact ? { ...page, players: history } : { ...full, players: [{ ...players[0], ...history[0] }] }
      : compact ? { ...page, players, dates, remaining: 1 } : { ...full, players };
    return businessEnvelope(req.bid, data);
  });
  app.actions.on('member.info', () => [{ code: ResultCode.Ok, message: 'ok', data: { UserId: 'viewer', Role: 'owner' } }]);
  app.actions.on('guild.info', () => [{ code: ResultCode.Ok, message: 'ok', data: { GuildId: 'benefits', MemberCount: 100 } }]);
  const options = { platform: 'qq-bot', botId: 'qq-pages', userId: 'viewer' };
  async function run(text: string, group = false) {
    const event = group ? app.events.groupMessage({ ...options, text, channelId: 'benefits' }) : app.events.privateMessage({ ...options, text });
    const result = await app.runHandler(benefit, event);
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    return { text: message.text, commands: message.commands };
  }
  await run('/群主福利', true);
  for (const action of ['玩家', '记录']) {
    compact = false;
    const old = await run('/群主福利 ' + action + ' 1');
    compact = true;
    const current = await run('/群主福利 ' + action + ' 1');
    assert.deepEqual(current, old);
    assert.match(current.text, action === '玩家' ? /青云/ : /2026-01-01/);
    assert.equal(current.commands.includes('/群主福利 指定 42'), action === '玩家');
    assert.ok(current.commands.includes('/群主福利 ' + action + ' 2'));
  }
  assert.equal(requests.filter(r => r.path.endsWith('/account.group-benefit')).length, 5);
});
