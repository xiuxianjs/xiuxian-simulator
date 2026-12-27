import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import list from '../../src/response/email/MyEmailList/res';
import detail from '../../src/response/email/findEmail/res';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());

const mail = { id: 101, name: '修仙奖励', subtitle: '活动奖励', data: '感谢参与活动。', time: '2026-12-18T08:30:00Z',
  state: 1, goods: [{ category: 'currency', name: '灵石', quantity: 30 }], canClaim: true, canDelete: false };

test('邮件列表展示时间、阅读及领取状态，分页和操作分区保留常驻底栏', async t => {
  let mode = 'list';
  const { app, requests } = await gameFixture(t, request => {
    if (mode === 'error') return businessEnvelope(request.bid, undefined, [{ title: '', heading: '', text: '暂无邮件', buttons: [], advice: [] }]);
    const items = mode === 'list' ? [mail, { ...mail, id: 102, state: 3, canClaim: false, canDelete: true }] : [];
    return businessEnvelope(request.bid, { pageText: '2', data: { page: 2, pageSize: 5, total: mode === 'empty' ? 0 : 12,
      list: items, hasClaimable: items.length > 0, hasDeletable: items.length > 0 } });
  });
  for (const [state, pattern, commands] of [
    ['list', /第2\/3页 · 共12条/, ['/查看邮件 101 p2', '/查看邮件 102 p2', '/我的邮件 1', '/我的邮件 3', '/一键领取邮件', '/一键删除邮件', '/更多']],
    ['empty', /状态：暂无邮件/, ['/我的邮件 1', '/更多']],
    ['page', /本页暂无邮件，当前共 12 封邮件/, ['/我的邮件 1', '/更多']],
    ['error', /邮件列表查询失败/, ['/我的邮件 2', '/我的邮件 1', '/更多']]
  ] as const) {
    mode = state;
    const result = await app.runHandler(list, app.events.privateMessage({ text: '/我的邮件 2', platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, pattern);
    assert.deepEqual(view.commands, [...commands, ...globalNavigationCommands]);
    if (state === 'list') {
      assert.match(view.text, /时间：2026-12-18 16:30:00/);
      assert.match(view.text, /阅读状态：未读/);
      assert.match(view.text, /阅读状态：已读/);
      assert.match(view.text, /附件状态：待领取/);
      assert.match(view.text, /附件状态：已领取/);
    } else {
      assert.doesNotMatch(view.text, /修仙奖励/);
    }
  }
  assert.equal(requests.length, 4);
});

test('邮件详情按真实生命周期展示附件，异常不回显输入且保留返回和底栏', async t => {
  let mode = 'read';
  const { app, requests } = await gameFixture(t, request => {
    if (['missing', 'error', 'invalid'].includes(mode)) return businessEnvelope(request.bid, undefined, [{
      title: '', heading: '', text: mode === 'missing' ? '该邮件不存在或当前不可查看' : mode === 'invalid' ? '没有找到编号为 输入占位词 的邮件' : '邮件详情查询失败，请稍后再试', advice: [], buttons: []
    }]);
    return businessEnvelope(request.bid, { ...mail, state: mode === 'claimed' ? 3 : 2,
      goods: mode === 'none' ? [] : mail.goods, canClaim: mode === 'read', canDelete: mode !== 'read' });
  });
  for (const [state, pattern, commands] of [
    ['read', /附件状态：待领取/, ['/领取邮件 101', '/我的邮件']],
    ['claimed', /附件状态：已领取/, ['/删除邮件 101', '/我的邮件']],
    ['none', /附件状态：无附件/, ['/删除邮件 101', '/我的邮件']],
    ['missing', /该邮件不存在或当前不可查看/, ['/我的邮件']],
    ['error', /邮件详情查询失败/, ['/查看邮件 101', '/我的邮件']],
    ['invalid', /请输入正确的邮件ID/, ['/我的邮件']]
  ] as const) {
    mode = state;
    const result = await app.runHandler(detail, app.events.privateMessage({ text: state === 'invalid' ? '/查看邮件 输入占位词' : '/查看邮件 101', platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, pattern);
    assert.deepEqual(view.commands, [...commands, ...globalNavigationCommands]);
    assert.doesNotMatch(JSON.stringify(result.messages[0].nodes), /输入占位词/);
    if (['read', 'claimed', 'none'].includes(state)) {
      assert.match(view.text, /阅读状态：已读/);
      assert.match(view.text, /时间：2026-12-18 16:30:00/);
      assert.match(view.text, /感谢参与活动/);
    }
  }
  assert.equal(requests.length, 6);
});

test('邮件详情正常、错件和失效均回第二页，不把来源写入业务参数', async t => {
  let state = 'ok';
  const { app } = await gameFixture(t, request => {
    assert.deepEqual(request.body.arguments, { idText: '101', idValue: '101' });
    if (state === 'missing') return businessEnvelope(request.bid, undefined, [{
      title: '', heading: '', text: '该邮件不存在或当前不可查看', advice: [], buttons: []
    }]);
    return businessEnvelope(request.bid, { ...mail, state: 2, id: state === 'ok' ? 101 : 102 });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (state of ['ok', 'wrong', 'missing']) {
    const text = '/查看邮件 101 p2';
    const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(view.commands.includes('/我的邮件 2'));
    assert.equal(view.commands.includes(text), state === 'wrong');
    assert.equal(view.text.includes(mail.data), state === 'ok');
  }
});
