import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createResult, ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';
after(() => shutdownLogger());
const member = {
  userId: 19,
  name: '青竹',
  realmName: '筑基后期',
  roleName: '长老',
  roleId: 3,
  contributionTotal: 120,
  weeklyActivity: 12,
  dailyActivity: 2,
  isDeputy: false,
  isOnLeave: false,
  leaveEndAt: null,
  userExists: true,
  appointableRoles: [{ id: 4, name: '弟子' }],
  canDemote: true
};
const own = { ...member, userId: 1, name: '青禾', roleName: '宗主', canDemote: false };
const roster = { membershipStatus: 'joined', guildName: '青云门', page: 1, pageSize: 5, total: 2, totalPages: 1, members: [own, member] };
const options = {
  membershipStatus: 'joined',
  guildName: '青云门',
  members: [own, member],
  kickableMembers: [member],
  roles: [
    { id: 4, name: '弟子' },
    { id: 3, name: '长老' }
  ]
};
const resign = {
  outcome: 'options',
  data: { membershipStatus: 'joined', operatorUserId: 1, operatorRoleName: '宗主', isDeputy: false, members: [own, member] }
};
const receipt = (outcome: string, message: string) => ({
  outcome: 'result',
  receipt: { outcome, message, guildId: 12, guildName: '青云门', targetUserId: 19, targetName: '青竹', roleName: '弟子', confirmationRequired: false },
  message
});
const confirmation = {
  outcome: 'confirmation',
  receipt: { outcome: 'confirmation_required', message: '确认卸任', guildId: 12, guildName: '青云门', confirmationRequired: true }
};
const feedback = (text: string) => ({ title: '', heading: '', text, buttons: [], advice: [] });
test('宗门成员管理真实路由保留权限及成员对象、回执和常驻底栏', async t => {
  let data: unknown;
  let reason: ReturnType<typeof feedback> | undefined;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data, reason ? [reason] : []));
  app.actions.on('mention.get', () => [createResult(ResultCode.Ok, 'No mentions', [])]);
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    {
      cmd: '/宗门成员列表',
      data: roster,
      lines: ['青竹（筑基后期） #19 · 长老', '日活：2 · 周活：12', '累计贡献：120'],
      actions: ['/查看信息 19', '/宗门成员列表 1']
    },
    { cmd: '/宗门成员列表', data: { ...roster, members: [], total: 0, totalPages: 0 }, lines: ['暂无成员记录'], actions: ['/宗门成员列表 1'] },
    { cmd: '/宗门成员列表', data: {}, lines: ['列表加载失败'], actions: ['/宗门成员列表 1'] },
    { cmd: '/宗门改职', data: options, lines: ['青竹 #19', '当前职位：长老', '可调整职位'], actions: ['/设置身份为 弟子 19'] },
    { cmd: '/宗门改职', data: { ...options, members: [own] }, lines: ['暂无可管理成员'], actions: ['/宗门成员列表'] },
    {
      cmd: '/设置身份为 弟子 19',
      data: receipt('appointed', '已任命青竹为弟子'),
      lines: ['任命成功', '青竹 #19', '宗门：青云门 #12', '新职位：弟子'],
      actions: ['/宗门改职']
    },
    { cmd: '/设置身份为 宗师 19', reason: feedback('职位【宗师】不存在'), lines: ['未找到匹配职位'], actions: ['/宗门改职'] },
    { cmd: '/设置身份为 弟子 19', data: {}, lines: ['结果待核对'], actions: ['/宗门成员列表'] },
    { cmd: '/卸任', data: resign, lines: ['当前身份：宗主', '变更后：弟子'], actions: ['/卸任 1', '/卸任 19'] },
    { cmd: '/卸任 1', data: confirmation, lines: ['确认要卸任当前职位', '60秒', '自动选择继任者'], actions: ['/卸任 1'] },
    { cmd: '/卸任 19', data: receipt('appointed', '已卸任青竹'), lines: ['卸任成功', '新职位：弟子'], actions: ['/宗门成员列表'] },
    { cmd: '/踢出成员', data: { outcome: 'directory', data: options }, lines: ['请选择可踢出成员', '长老'], actions: ['/踢出成员 19'] },
    { cmd:'/踢出成员 19',data:{outcome:'preview',quote:{name:'青竹',target:19,guildName:'青云门',reference:'r1_1_gk_abc_0123456789abcdef01234567'}},lines:['青竹 #19','60 秒内有效'],actions:['/踢出成员 确认 r1_1_gk_abc_0123456789abcdef01234567'] },
    { cmd: '/踢出成员 确认 r1_1_gk_abc_0123456789abcdef01234567', data: receipt('kicked', '已踢出青竹'), lines: ['踢出成功', '青竹 #19', '宗门：青云门 #12'], actions: ['/宗门成员列表'] },
    { cmd: '/踢出成员 19', data: { outcome: 'no_target' }, lines: ['未能确定操作对象'], actions: ['/踢出成员'] },
    { cmd: '/踢出成员 19', data: {}, lines: ['结果待核对'], actions: ['/宗门成员列表'] }
  ];
  for (const item of cases)
    for (const priv of [true, false]) {
      data = item.data;
      reason = item.reason;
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
      if (item.lines.includes('结果待核对')) assert.ok(!view.commands.includes(item.cmd));
    }
  assert.equal(requests.length, cases.length * 2);
});
