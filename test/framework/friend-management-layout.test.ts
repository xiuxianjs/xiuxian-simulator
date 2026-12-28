import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());
const access = { canUseFifthLayerFeature: true, canUseSpar: true, realmName: '炼气五层' };
const target = { outcome: 'confirmation_required', realmName: '炼气五层', targetId: '2', target: { id: 2, name: '青云' } };

test('好友删除确认、黑名单及操作回执保留原指令和五键，未知状态不报告成功', async t => {
  let data: unknown;
  let reason: string | undefined;
  const { app, requests } = await gameFixture(t, request => reason === undefined
    ? businessEnvelope(request.bid, data)
    : businessEnvelope(request.bid, undefined, [{ title: '', heading: '', text: reason, buttons: [], advice: [] }]));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const rows = Array.from({ length: 6 }, (_, i) => ({ id: 21 + i, blockedUserId: 2 + i, blockedUserName: '青云', createdAt: '2026-12-18T08:30:00Z' }));
  for (const [command, value, error, pattern, commands] of [
    ['/删除好友 2', target, undefined, /等待确认删除/, ['/删除好友 2 确认', '/查看信息 2', '/我的好友']],
    ['/删除好友 2 确认', { ...target, outcome: 'result', removal: { outcome: 'removed', realmName: null } }, undefined, /已删除好友/, ['/我的好友']],
    ['/删除好友 2 确认', { ...target, outcome: 'result', removal: { outcome: 'companion', realmName: null } }, undefined, /道侣关系受保护/, ['/我的道侣', '/我的好友']],
    ['/删除好友 2 确认', { ...target, outcome: 'result', removal: { outcome: 'failed', realmName: null } }, undefined, /结果待核对/, ['/我的好友']],
    ['/黑名单 2', { access, data: rows }, undefined, /已拉黑 6 位道友/, ['/取消拉黑 26', '/黑名单 1', '/黑名单 2', '/好友设置', '/我的好友']],
    ['/黑名单', { access, data: [] }, undefined, /黑名单为空/, ['/黑名单 1', '/好友设置', '/我的好友']],
    ['/黑名单', undefined, '内部诊断占位词', /黑名单加载失败/, ['/黑名单 1', '/我的好友']],
    ['/拉黑 青云', { access, data: { outcome: 'blocked', name: '青云', realmName: null } }, undefined, /状态：已拉黑/, ['/黑名单', '/我的好友']],
    ['/拉黑 青云', { access, data: { outcome: 'failed', name: null, realmName: null } }, undefined, /结果待核对/, ['/黑名单', '/我的好友']],
    ['/取消拉黑 21', { access, data: { outcome: 'removed', name: '青云', blockedUserId: 2, realmName: null } }, undefined, /已解除拉黑/, ['/查看信息 2', '/黑名单', '/我的好友']],
    ['/取消拉黑 21', { access, data: { outcome: 'not_found', name: null, blockedUserId: null, realmName: null } }, undefined, /记录不可处理/, ['/黑名单', '/我的好友']]
  ] as const) {
    data = value;
    reason = error;
    const result = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, pattern);
    assert.doesNotMatch(view.text, /内部诊断占位词/);
    assert.deepEqual(view.commands, [...commands, ...globalNavigationCommands]);
    if (command === '/黑名单 2') {
      assert.match(view.text, /#26 · 黑名单记录/);
      assert.match(view.text, /第2\/2页/);
      assert.match(view.text, /拉黑时间：2026-12-18 16:30:00/);
    }
    if (pattern.source.includes('待核对')) assert.doesNotMatch(view.text, /已删除好友|已将.*加入黑名单|已解除拉黑/);
  }
  assert.equal(requests.length, 11);
});

test('黑名单新旧结果的气泡、总数、记录编号与翻页指令一致', async t => {
  let data: unknown;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, { access, data }));

  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const rows = Array.from({ length: 100 }, (_, i) => ({
    id: 201 + i, blockedUserName: i === 1 ? '' : `青云${i}`, createdAt: '2026-12-18T08:30:00Z'
  }));
  const query = async (page: number, payload: unknown) => {
    data = payload;
    const result = await app.dispatch(app.events.privateMessage({ text: `/黑名单 ${page}`, platform: 'qq-bot' }));

    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    assert.equal(requests.at(-1)?.listPage, `v1/${page}`);
    assert.deepEqual(requests.at(-1)?.body.arguments, {});

    return inspectMessage(result.messages[0].nodes);
  };

  for (const [total, page, start] of [[0, 1, 0], [6, 1, 0], [6, 2, 5], [6, 99, 5], [100, 20, 95]]) {
    const full = rows.slice(0, total);
    const old = await query(page, full);
    const current = await query(page, { items: full.slice(start, start + 5), total });

    assert.equal(current.text, old.text);
    assert.deepEqual(current.commands, old.commands);
    if (total) assert.ok(current.commands.includes(`/取消拉黑 ${201 + start}`));
  }
  assert.match((await query(1, { items: [], total: 6 })).text, /黑名单加载失败/);
});
