import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';
after(() => shutdownLogger());
const content = { hasMembership: true, guildName: '青云门', notice: '同门共修', intro: '问道长青' };
const essence = {
  hasMembership: true,
  guildName: '青云门',
  items: [{ id: 31, content: '道法自然', creatorName: '青竹', createdAt: '2026-12-22T04:00:00Z' }],
  page: 1,
  total: 6,
  totalPages: 2
};
const usage = { outcome: 'usage' };
const noticeUpdated = { outcome: 'result', message: '宗门公告设置成功', receipt: { field: 'notice', outcome: 'updated' } };
const introUpdated = { outcome: 'result', message: '宗门简介设置成功', receipt: { field: 'intro', outcome: 'updated' } };
const added = { outcome: 'result', message: '宗门精华添加成功', receipt: { outcome: 'added', id: 31 } };
const removed = { outcome: 'result', message: '宗门精华移除成功', receipt: { outcome: 'removed' } };
const renamed = { outcome: 'result', message: '改名成功，宗门名称已更新为：长青门', receipt: { outcome: 'renamed', guildName: '长青门' } };
const realm = { outcome: 'result', message: '✅ 设置成功\n入宗最低境界：金丹期', receipt: { outcome: 'updated', minRealmId: 7, realmName: '金丹期' } };
const clear = { outcome: 'result', message: '已取消入宗境界限制', receipt: { outcome: 'updated', minRealmId: null, realmName: '无限制' } };
const feedback = (text: string) => ({ title: '', heading: '', text, buttons: [], advice: [] });
test('宗门设置及内容管理保留既有权限、审核和结果状态', async t => {
  let data: unknown;
  let reason: ReturnType<typeof feedback> | undefined;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data, reason ? [reason] : []));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    { cmd: '/宗门公告', data: content, lines: ['青云门', '已发布公告', '同门共修', '编辑权限'], actions: ['/设置宗门公告'] },
    { cmd: '/宗门公告', data: { ...content, notice: null }, lines: ['暂无宗门公告'], actions: ['/设置宗门公告'] },
    { cmd: '/宗门简介', data: content, lines: ['问道长青', '已发布简介'], actions: ['/设置宗门简介'] },
    { cmd: '/宗门简介', data: {}, lines: ['加载失败'], actions: ['/宗门简介'] },
    { cmd: '/宗门公告', reason: feedback('你还未加入任何宗门'), lines: ['尚未加入宗门'], actions: ['/宗门列表'] },
    {
      cmd: '/设置宗门公告',
      data: usage,
      lines: ['待填写内容', '公告内容不能超过50字', '副宗主及以上', '内容需通过审核'],
      actions: ['/设置宗门公告 ', '/宗门公告']
    },
    { cmd: '/设置宗门简介', data: usage, lines: ['简介内容不能超过30字'], actions: ['/设置宗门简介 '] },
    { cmd: '/设置宗门公告 测试正文', data: noticeUpdated, lines: ['设置成功'], actions: ['/宗门公告'] },
    { cmd: '/设置宗门简介 测试正文', data: introUpdated, lines: ['设置成功'], actions: ['/宗门简介'] },
    { cmd: '/设置宗门公告 测试正文', reason: feedback('宗门内容未通过审核，请修改后重试'), lines: ['内容审核未通过'], actions: ['/设置宗门公告 '] },
    { cmd: '/设置宗门公告 测试正文', reason: feedback('宗门内容审核暂不可用，请稍后再试'), lines: ['审核暂不可用'], actions: ['/设置宗门公告 '] },
    { cmd: '/设置宗门公告 测试正文', reason: feedback('只有副宗主及以上才能执行此操作'), lines: ['操作受限'], actions: ['/宗门公告'] },
    { cmd: '/设置宗门公告 测试正文', data: {}, lines: ['结果待核对'], actions: ['/宗门公告'] },
    {
      cmd: '/宗门精华',
      data: essence,
      lines: ['精华 #31', '创建者：青竹', '道法自然', '2026-12-22 12:00:00', '上限：20条'],
      actions: ['/宗门精华 2', '/添加精华', '/移除精华 31']
    },
    { cmd: '/宗门精华', data: { ...essence, items: [], total: 0, totalPages: 0 }, lines: ['暂无精华内容'], actions: ['/添加精华'] },
    { cmd: '/添加精华', data: usage, lines: ['50字', '长老及以上职位', '最多20条精华'], actions: ['/添加精华 '] },
    { cmd: '/添加精华 测试正文', data: added, lines: ['添加成功', '精华编号：31'], actions: ['/宗门精华'] },
    { cmd: '/移除精华 31', data: removed, lines: ['精华 #31', '移除成功'], actions: ['/宗门精华'] },
    { cmd: '/移除精华 31', data: {}, lines: ['结果待核对'], actions: ['/宗门精华'] },
    { cmd: '/宗门改名', data: usage, lines: ['仅宗主', '更名卡 ×1', '限制2-6个字'], actions: ['/宗门改名 '] },
    { cmd: '/宗门改名 长青门', data: renamed, lines: ['宗门名称：长青门', '改名成功', '更名卡 ×1'], actions: ['/我的宗门 资料'] },
    { cmd: '/宗门改名 长青门', reason: feedback('宗门改名失败：物品数量不足'), lines: ['操作未完成'], actions: ['/储物袋', '/商店 万宝楼'] },
    { cmd: '/设置申请宗门最低境界 金丹期', data: realm, lines: ['设置成功', '入宗要求：金丹期'], actions: ['/我的宗门 资料'] },
    { cmd: '/设置申请宗门最低境界 无', data: clear, lines: ['无额外境界限制', '已取消入宗境界限制'], actions: ['/我的宗门 资料'] }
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
      assert.ok(!view.text.includes('测试正文'));
      assert.ok(!view.commands.some(cmd => cmd.includes('测试正文')));
      if (item.lines.includes('结果待核对')) assert.ok(!view.commands.includes(item.cmd));
    }
  assert.equal(requests.length, cases.length * 2);
});
