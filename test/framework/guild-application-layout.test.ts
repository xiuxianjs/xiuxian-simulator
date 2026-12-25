import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());
const appRow = {
  id: 91,
  guildId: 12,
  guildName: '青云门',
  guildNameText: '青云门',
  status: 0,
  statusText: '待审核',
  createdAt: '2026-12-21T04:00:00Z',
  createdDateText: '2026/12/21',
  canCancel: true
};
const own = { hasGuild: false, guildName: null, guildNameText: '', applications: [appRow] };
const review = {
  hasGuild: true,
  canReview: true,
  isDeputy: true,
  guildName: '青云门',
  roleName: '长老',
  currentPage: 1,
  totalPages: 2,
  total: 6,
  applications: [{ id: 91, userId: 19, userName: '青竹', realmName: '筑基后期', createdAt: '2026-12-21T04:00:00Z' }]
};
const apply = { outcome: 'result', receipt: { applicationId: 91, guildId: 12, guildName: '青云门', levelName: '3级', memberCount: 8 } };
const decision = (approved: boolean) => ({
  outcome: 'result',
  receipt: {
    outcome: approved ? 'approved' : 'rejected',
    applicationId: 91,
    guildId: 12,
    applicantId: 19,
    applicantName: '青竹',
    message: approved ? '同意申请' : '拒绝申请'
  },
  message: approved ? '同意申请' : '拒绝申请'
});
const cancel = { outcome: 'result', receipt: { outcome: 'cancelled', guildExists: true, guildName: '青云门' }, message: '已取消对【青云门】的加入申请' };
const feedback = (text: string, heading = '') => ({ title: '', heading, text, buttons: [], advice: [] });
test('宗门申请与审核真实路由保留对象、申请编号、权限状态及五键', async t => {
  let data: unknown;
  let reason: ReturnType<typeof feedback> | undefined;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data, reason ? [reason] : []));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    {
      cmd: '/加入宗门 12',
      data: apply,
      lines: ['青云门 #12', '申请已提交，待审核', '申请编号：91', '等级：3级', '成员人数：8人'],
      actions: ['/我的申请', '/宗门列表']
    },
    { cmd: '/加入宗门 12', reason: feedback('已经申请过该宗门'), lines: ['已提交，待审核'], actions: ['/我的申请'] },
    { cmd: '/加入宗门 12', data: {}, lines: ['结果待核对'], actions: ['/我的申请'] },
    { cmd: '/加入宗门', data: { outcome: 'usage' }, lines: ['请选择申请宗门'], actions: ['/宗门列表'] },
    {
      cmd: '/我的申请',
      data: own,
      lines: ['青云门 #12', '待审核', '申请编号：91', '2026-12-21 12:00:00'],
      actions: ['/取消宗门申请 91', '/我的申请', '/宗门列表']
    },
    { cmd: '/我的申请', data: { ...own, applications: [] }, lines: ['暂无待审核申请'], actions: ['/宗门列表'] },
    {
      cmd: '/我的申请',
      data: { ...own, hasGuild: true, guildName: '青云门', guildNameText: '青云门', applications: [] },
      lines: ['已加入宗门', '宗门：青云门'],
      actions: []
    },
    { cmd: '/我的申请', data: {}, lines: ['申请列表加载失败'], actions: ['/我的申请'] },
    {
      cmd: '/宗门审核',
      data: review,
      lines: ['待审核 6 条', '审核身份：代理宗主', '青竹 #19', '申请编号：91', '境界：筑基后期'],
      actions: ['/宗门审核同意 19', '/宗门审核拒绝 19', '/宗门审核 2']
    },
    { cmd: '/宗门审核', data: { ...review, applications: [], total: 0, totalPages: 0 }, lines: ['暂无待审核的申请'], actions: ['/宗门审核 1'] },
    { cmd: '/宗门审核', data: { ...review, canReview: false, isDeputy: false, roleName: '弟子' }, lines: ['无审核权限', '当前职位：弟子'], actions: [] },
    { cmd: '/宗门审核', reason: feedback('只有长老及以上才能执行此操作\n\n当前职位：弟子', '权限不足'), lines: ['无审核权限'], actions: [] },
    { cmd: '/宗门审核', data: {}, lines: ['申请列表加载失败'], actions: ['/宗门审核 1'] },
    {
      cmd: '/宗门审核同意 19',
      data: decision(true),
      lines: ['青竹 #19', '同意成功', '宗门编号：12', '申请编号：91', '玩家已成功加入宗门'],
      actions: ['/宗门审核', '/宗门成员列表']
    },
    { cmd: '/宗门审核拒绝 19', data: decision(false), lines: ['拒绝成功', '本次入宗申请已拒绝'], actions: ['/宗门审核'] },
    { cmd: '/宗门审核同意 19', reason: feedback('申请人已加入其他宗门', '❌ 审核失败'), lines: ['申请已自动拒绝'], actions: ['/宗门审核'] },
    { cmd: '/宗门审核同意 19', data: {}, lines: ['结果待核对'], actions: ['/宗门审核'] },
    { cmd: '/取消宗门申请', data: { outcome: 'list', data: own }, lines: ['青云门 #12', '申请编号：91'], actions: ['/取消宗门申请 91', '/我的申请'] },
    { cmd: '/取消宗门申请 91', data: cancel, lines: ['取消成功', '申请编号：91', '已取消对【青云门】的加入申请'], actions: ['/我的申请', '/宗门列表'] },
    {
      cmd: '/取消宗门申请 91',
      reason: feedback('申请记录不存在或已处理', '取消失败'),
      lines: ['操作未完成', '申请记录不存在或已处理'],
      actions: ['/我的申请']
    },
    { cmd: '/取消宗门申请 91', data: {}, lines: ['结果待核对'], actions: ['/我的申请'] }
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
      assert.ok(view.commands.every(cmd => [...cmd].length <= 80));
      if (item.lines.includes('结果待核对') || item.lines.includes('无审核权限'))
        assert.ok(!view.commands.some(cmd => /^\/(宗门审核同意|宗门审核拒绝|取消宗门申请|加入宗门)\s/.test(cmd)));
    }
  assert.equal(requests.length, cases.length * 2);
});
