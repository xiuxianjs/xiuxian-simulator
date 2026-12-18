import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { matchesGameCommand } from '../../src/router';
import benefit from '../../src/response/notification/benefit/res';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('群主福利只允许群主操作，群内不展示明细，私聊逐次复核群主', async t => {
  const reference = 'r1_1_qb_abcd_0123456789abcdef01234567';
  const { app, requests } = await gameFixture(t, req => {
    const args = req.body.arguments as { action: string };
    return businessEnvelope(req.bid, {
      members:100,registered:11,active:[1,2,3,4,5,6,10],dates:['12-12','12-13','12-14','12-15','12-16','12-17','12-18'],
      limit:1,used:0,remaining:1,nextLimit:3,nextActive:30,nextMembers:300,missingMembers:200,missingActive:20,page:1,pages:3,
      players:[{id:42,name:'青云',active:[true,false,false,false,false,false,true]}],
      ...(args.action==='preview'?{reference,recipient:42,name:'青云',days:30}:{}),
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
  assert.match((await run('/群主福利 玩家 1')).text,/仅当前群主/);
  assert.equal(requests.length,before);
});
