import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import overview from '../../src/response/friend/friendList/res';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());

const access = { canUseFifthLayerFeature: true, canUseSpar: true, realmName: '炼气五层' };
const friend = {
  friendId: 12, friendName: '青禾', relationType: 1, relationText: '道友', intimacy: 100, spiritBondLevel: '初识',
  canProposeCompanion: true, gender: 1, hasCompanion: false, userExists: true
};
const application = { id: 101, fromUserId: 12, fromUserName: '青禾', fromUserRealmId: 4, fromUserRealmName: '炼气五层',
  message: '一起修炼', createdAt: '2026-12-18T08:30:00Z' };

test('我的好友保留关系、资格、原操作及五键，区分空页与查询失败', async t => {
  let mode = 'list';
  const { app, requests } = await gameFixture(t, request => {
    if (mode === 'error') return businessEnvelope(request.bid, undefined, [{ title: '', heading: '', text: '内部诊断占位词', buttons: [], advice: [] }]);
    const allowed = mode !== 'locked';
    return businessEnvelope(request.bid, { access: { ...access, canUseFifthLayerFeature: allowed, canUseSpar: mode !== 'no-spar' }, data: allowed ? {
      total: mode === 'empty' ? 0 : 12, currentPage: mode === 'out' ? 99 : 2, pageSize: 5, maxFriends: 30, myGender: 2, hasCompanion: false,
      list: ['list', 'no-spar'].includes(mode) ? [friend] : []
    } : null });
  });
  for (const state of ['list', 'no-spar', 'empty', 'out', 'error', 'locked']) {
    mode = state;
    const result = await app.runHandler(overview, app.events.privateMessage({ text: '/我的好友 2', platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
    if (state === 'list' || state === 'no-spar') {
      assert.match(view.text, /青禾 #12/);
      assert.match(view.text, /关系：道友/);
      assert.match(view.text, /第2\/3页/);
      for (const cmd of ['/查看信息 12', '/查看灵田 12', '/赠送 12', '/发飞信 12 ', '/删除好友 12', '/结为道侣 青禾', '/好友申请', '/更多 社交']) assert.ok(view.commands.includes(cmd), cmd);
      assert.equal(view.commands.includes('/比试 12'), state === 'list');
    } else if (state === 'locked') {
      assert.ok(view.commands.includes('/天书'));
      assert.ok(!view.commands.includes('/结交 '));
    } else {
      assert.match(view.text, state === 'empty' ? /暂无好友/ : state === 'out' ? /本页暂无好友/ : /我的好友加载失败/);
      assert.doesNotMatch(view.text, /内部诊断占位词|第99\/3页/);
      assert.ok(view.commands.includes('/更多 社交'));
      if (state === 'error') assert.ok(view.commands.includes('/我的好友 2'));
    }
  }
  assert.equal(requests.length, 6);
});

test('好友申请按有效申请分页，处理按钮使用申请编号，查看信息使用道友编号', async t => {
  let mode = 'list';
  const rows = Array.from({ length: 6 }, (_, i) => ({ ...application, id: 101 + i, fromUserId: 12 + i }));
  const { app, requests } = await gameFixture(t, request => mode === 'error'
    ? businessEnvelope(request.bid, undefined, [{ title: '', heading: '', text: '内部诊断占位词', advice: [], buttons: [] }])
    : businessEnvelope(request.bid, { access, data: mode === 'empty' ? [] : mode === 'page' ? { total: rows.length, items: rows.slice(5) } : rows }));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const state of ['list', 'page', 'empty', 'error']) {
    mode = state;
    const result = await app.dispatch(app.events.privateMessage({ text: '/好友申请 2', platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
    assert.ok(view.commands.includes('/我的好友'));
    if (state === 'list' || state === 'page') {
      assert.match(view.text, /6 条待处理结交申请/);
      assert.match(view.text, /青禾 #17/);
      assert.match(view.text, /申请编号：106/);
      assert.match(view.text, /申请时间：2026-12-18 16:30:00/);
      assert.match(view.text, /附言：一起修炼/);
      assert.deepEqual(view.commands, ['/查看信息 17', '/同意结交 106', '/拒绝结交 106', '/好友申请 1', '/好友申请 2', '/我的好友', ...globalNavigationCommands]);
    } else {
      assert.match(view.text, state === 'empty' ? /暂无待处理的结交申请/ : /结交申请加载失败/);
      assert.doesNotMatch(view.text, /内部诊断占位词/);
      assert.ok(!view.commands.some(command => /同意结交|拒绝结交/.test(command)));
    }
    assert.equal(requests.at(-1)?.listPage, 'v1/2');
    assert.deepEqual(requests.at(-1)?.body.arguments, {});
  }
  assert.equal(requests.length, 4);
});
