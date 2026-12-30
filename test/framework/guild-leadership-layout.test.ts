import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';
after(() => shutdownLogger());
const base = { guildId: 12, guildName: '青云门' };
const candidates = {
  ...base,
  outcome: 'candidates',
  message: '请选择宗主职位的成员',
  confirmationRequired: false,
  candidates: [{ index: 1, name: '青竹', roleName: '长老', weeklyActivity: 23, contributionTotal: 120 }]
};
const transferPreview = {
  ...candidates,
  outcome: 'confirmation_required',
  message: '确认将宗主职位转让给【青竹】？',
  confirmationRequired: true,
  targetName: '青竹',
  confirmationExpiresInSeconds: 60
};
const transferReceipt = {
  ...base,
  outcome: 'transferred',
  message: '宗主转让成功！\n【青竹】已成为【青云门】的新宗主\n您现在是弟子',
  confirmationRequired: false,
  targetName: '青竹',
  targetUserId: 19,
  roleName: '宗主',
  candidates: []
};
const absenceReceipt = {
  receipt: {
    ...base,
    outcome: 'leave_granted',
    message: '请假成功，将于2026/12/25结束',
    confirmationRequired: false,
    targetName: '青竹',
    targetUserId: 19,
    roleName: '长老'
  },
  message: '请假成功，将于2026/12/25结束\n代理人：青竹（长老）\n请假期间不会被弹劾'
};
const leavePreview = { ...base, outcome: 'confirmation_required', message: '确认退出【青云门】', confirmationRequired: true };
const leaveReceipt = {
  ...base,
  outcome: 'left',
  message: '您已退出【青云门】\n【青竹】继任为新宗主',
  confirmationRequired: false,
  targetName: '青竹',
  targetUserId: 19,
  roleName: '宗主',
  cooldownUntil: '2026-12-23T00:00:00+08:00'
};
const dissolvePreview = {
  ...base,
  outcome: 'confirmation_required',
  message: '确认解散【青云门】',
  confirmationRequired: true,
  confirmationExpiresInSeconds: 60,
  memberCount: 0,
  refundPerMember: 0
};
const dissolution = {
  ...base,
  outcome: 'dissolved',
  message: '宗门【青云门】已成功解散\n每位成员获得30灵石补偿',
  confirmationRequired: false,
  memberCount: 8,
  refundPerMember: 30
};
const feedback = (text: string, heading = '') => ({ title: '', heading, text, buttons: [], advice: [] });
test('宗门领导与退宗操作保持服务端规则、确认分支及五键', async t => {
  let data: unknown;
  let reply: ReturnType<typeof feedback> | undefined;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data, reply ? [reply] : []));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    {cmd:'/取消解散宗门',data:{deleted:true},lines:['已取消解散宗门操作'],actions:['/我的宗门']},
    {cmd:'/取消宗主转让',data:{deleted:true},lines:['已取消宗主转让操作'],actions:['/我的宗门']},
    { cmd: '/宗主转让', data: candidates, lines: ['青云门 #12', '候选序号 1', '青竹', '本周活跃：23', '累计贡献：120', '冷却7天'], actions: ['/宗主转让 1'] },
    { cmd: '/宗主转让 1', data: transferPreview, lines: ['待确认转让', '目标：青竹', '确认有效期：60秒', '自己降为弟子'], actions: ['/宗主转让 1','/取消宗主转让'] },
    { cmd: '/宗主转让 1', data: transferReceipt, lines: ['转让成功', '新宗主：青竹 #19', '你的职位：弟子'], actions: ['/宗门成员列表'] },
    { cmd: '/宗主转让 1', reply: feedback('宗主转让冷却中，还需等待3天'), lines: ['操作未完成', '还需等待3天'], actions: ['/我的宗门'] },
    { cmd: '/宗主转让 1', data: {}, lines: ['结果待核对'], actions: ['/宗门成员列表'] },
    { cmd: '/宗主请假', data: absenceReceipt, lines: ['请假成功', '期限：3天', '代理人：青竹 #19', '2026/12/25', '每周一次'], actions: ['/宗门成员列表'] },
    { cmd: '/宗主请假', reply: feedback('只有宗主才能请假'), lines: ['操作受限'], actions: [] },
    { cmd: '/宗主请假', data: {}, lines: ['结果待核对'], actions: ['/宗门成员列表'] },
    { cmd: '/退出宗门', data: leavePreview, lines: ['待确认退出', '次日零点', '继任', '红包', '确认有效期：60秒'], actions: ['/退出宗门', '/取消退出宗门'] },
    { cmd: '/退出宗门', data: leaveReceipt, lines: ['退出成功', '继任宗主：青竹 #19', '2026-12-23 00:00:00'], actions: ['/宗门列表'] },
    { cmd: '/退出宗门', reply: feedback('仍有未回收的宗门红包，请等待领完或过期后回收'), lines: ['操作未完成'], actions: ['/我发的红包'] },
    { cmd: '/取消退出宗门', data: { deleted: true }, lines: ['已取消退出宗门操作'], actions: [] },
    { cmd: '/取消退出宗门', data: { deleted: false }, lines: ['暂无待确认的退出操作'], actions: [] },
    { cmd: '/退出宗门', data: {}, lines: ['结果待核对'], actions: ['/宗门列表'] },
    {
      cmd: '/解散宗门',
      data: dissolvePreview,
      lines: ['待确认解散', '仅宗主', '所有成员将失去宗门身份', '灵石将平分', '整数份额', '实际金额以结算为准'],
      actions: ['/解散宗门']
    },
    { cmd: '/解散宗门', data: dissolution, lines: ['解散成功', '8 位成员', '每位成员 30 灵石'], actions: ['/宗门列表'] },
    { cmd: '/解散宗门', reply: feedback('没有执行该操作的权限', '解散失败'), lines: ['操作受限', '解散失败'], actions: [] },
    { cmd: '/解散宗门', data: {}, lines: ['结果待核对'], actions: ['/宗门列表'] }
  ];
  for (const item of cases)
    for (const priv of [true, false]) {
      data = item.data;
      reply = item.reply;
      const result = await app.dispatch(
        priv ? app.events.privateMessage({ text: item.cmd, platform: 'qq-bot' }) : app.events.groupMessage({ text: item.cmd, platform: 'qq-bot' })
      );
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1, item.cmd);
      const output = result.messages[0];
      assert.equal(result.actions[output.actionIndex].results?.[0].code, ResultCode.Ok);
      const view = inspectMessage(output.nodes);
      for (const line of item.lines) assert.ok(view.text.includes(line), view.text);
      for (const action of item.actions) assert.ok(view.commands.includes(action), action + view.text);
      assert.ok(view.commands.includes('/我的宗门'));
      assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
      assert.ok(view.commands.every(cmd => [...cmd].length <= 80));
      if (item.lines.includes('结果待核对')) assert.ok(!view.commands.includes(item.cmd));
    }
  assert.equal(requests.length, cases.length * 2);
});

test('创建宗门先展示服务端总价，原确认按钮只提交引用',async t=>{
 const reference='r1_1_gc_abc_0123456789abcdef01234567';
 const {app,requests}=await gameFixture(t,req=>businessEnvelope(req.bid,requests.length===1?
   {outcome:'preview',quote:{name:'青云门',cost:100,reference}}:
   {outcome:'result',receipt:{name:'青云门',guildId:12}}));
 await app.mount({responseRouter:app.run(createGameRouter).router});
 const send=async(text:string)=>inspectMessage((await app.dispatch(app.events.privateMessage({text,platform:'qq-bot'}))).messages[0].nodes);
 const view=await send('/创建宗门 青云门');
 assert.match(view.text,/消耗：100 灵石/);
 assert.deepEqual(requests[0].body.arguments,{previewName:'青云门'});
 const button=view.commands.find(c=>c.startsWith('/创建宗门 确认 '));
 assert.equal(button,'/创建宗门 确认 '+reference);
 assert.ok(button&&[...button].length<=80);
 const receipt=await send(button);
 assert.match(receipt.text,/创建成功/);
 assert.match(receipt.text,/#12/);
 assert.ok(receipt.commands.includes('/我的宗门'));
 assert.deepEqual(requests[1].body.arguments,{reference});
});

test('创建宗门确认失效与回执缺失只提供安全入口',async t=>{
 const reference='r1_1_gc_abc_0123456789abcdef01234567';
 let expired=true;
 const {app,requests}=await gameFixture(t,r=>expired?businessEnvelope(r.bid,undefined,[{title:'',heading:'',text:'确认已过期，请重新预览',buttons:[],advice:[]}]):businessEnvelope(r.bid,{}));
 await app.mount({responseRouter:app.run(createGameRouter).router});
 for(const status of ['确认已失效','结果待核对']){
  const result=await app.dispatch(app.events.groupMessage({text:'/创建宗门 确认 '+reference,platform:'qq-bot'}));
  const view=inspectMessage(result.messages[0].nodes);
  assert.ok(view.text.includes(status),view.text);
  assert.ok(view.commands.includes('/宗门列表'));
  assert.ok(!view.commands.some(c=>c.includes('确认 ')));
  if(!expired)assert.ok(view.commands.includes('/我的宗门'));
  expired=false;
 }
 assert.equal(requests.length,2);
});

test('弹劾宗主只读预览、确认及失效回执保留五键和返回入口',async t=>{
 const reference='r1_1_gi_abc_0123456789abcdef01234567';
 const quote={name:'青云',actorRole:'弟子',requiredCount:5,impeachCount:4,inactiveHours:48,reference};
 const {app,requests}=await gameFixture(t,r=>requests.length===1?businessEnvelope(r.bid,{outcome:'preview',quote}):businessEnvelope(r.bid,undefined,[{title:'',heading:'',text:'确认已过期，请重新预览',buttons:[],advice:[]}]));
 await app.mount({responseRouter:app.run(createGameRouter).router});
 const send=async(text:string)=>inspectMessage((await app.dispatch(app.events.privateMessage({text,platform:'qq-bot'}))).messages[0].nodes);
 const preview=await send('/弹劾宗主');
 assert.match(preview.text,/48小时/);
 assert.match(preview.text,/累计4\/5天/);
 assert.ok(preview.commands.includes('/我的宗门'));
 assert.deepEqual(preview.commands.slice(-5),['/我','/属性面板','/查看主线','/我的活动','/商店']);
 const confirm='/弹劾宗主 确认 '+reference;
 assert.ok(preview.commands.includes(confirm));
 const expired=await send(confirm);
 assert.match(expired.text,/确认失效/);
 assert.ok(!expired.commands.includes(confirm));
 assert.deepEqual(requests.map(r=>r.body.arguments),[{preview:true},{reference}]);
});
