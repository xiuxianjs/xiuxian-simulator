import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());

test('宗门成员精简页与旧版同文案、翻页和按钮，保留原请求页码', async t => {
  const base = { guildName: '青云门', page: 2, total: 8, totalPages: 2 };
  const stats = { dailyActivity: 8, weeklyActivity: 20, contributionTotal: 102 };
  const leaveEndAt = '2026-12-29T13:00:00+08:00';
  const full = {
    ...base, membershipStatus: 'joined', pageSize: 5,
    members: [
      { ...stats, userId: 1, roleId: 2, name: '青竹', realmName: '炼气', roleName: '长老', isOnLeave: false, isDeputy: true, leaveEndAt: null },
      { ...stats, userId: 2, roleId: 1, name: '白云', realmName: null, roleName: '宗主', isOnLeave: true, isDeputy: false, leaveEndAt },
      { ...stats, userId: 3, roleId: 3, name: null, realmName: null, roleName: null, isOnLeave: false, isDeputy: false, leaveEndAt: null }
    ]
  };
  const values = { daily: 8, weekly: 20, contribution: 102 };
  const compact = {
    ...base,
    items: [
      { ...values, userId: 1, name: '青竹（炼气）', role: '代理宗主' },
      { ...values, userId: 2, name: '白云（未知）', role: '宗主', leaveEndAt },
      { ...values, userId: 3, name: '未知', role: '弟子' }
    ]
  };
  let data: unknown;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const group of [false, true]) {
    const views: { text: string; commands: string[] }[] = [];
    for (data of [full, compact]) {
      const input = { text: '/宗门成员列表 99', platform: 'qq-bot' };
      const result = await app.dispatch(group ? app.events.groupMessage(input) : app.events.privateMessage(input));
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1);
      const output = result.messages[0];
      assert.equal(result.actions[output.actionIndex].results?.[0].code, ResultCode.Ok);
      const request = requests.at(-1)!;
      assert.equal(request.listPage, 'v1/99');
      assert.deepEqual(request.body.arguments, { page: 99 });
      const view = inspectMessage(output.nodes);
      for (const label of ['青竹（炼气）', '代理宗主', '请假中', '白云（未知）', '弟子', '累计贡献：102']) assert.ok(view.text.includes(label), view.text);
      for (const command of ['/宗门成员列表 1', '/宗门成员列表 2', '/我的宗门', '/查看信息 2']) assert.ok(view.commands.includes(command), view.commands.join(','));
      assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
      views.push({ text: view.text, commands: view.commands });
    }
    assert.deepEqual(views[1], views[0]);
  }
  assert.equal(requests.length, 4);
});
