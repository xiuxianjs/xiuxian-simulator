import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import mine from '../../src/response/feedbacks/feedbacksMe/res';
import detail from '../../src/response/feedbacks/feedbackInfo/res';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());

const feedback = {
  id: 12,
  content: '建议优化反馈记录列表和详情页，让提交时间及处理状态更加清楚。',
  isReplied: false,
  feedbackTime: '2026-12-18T08:30:00Z'
};

test('我的反馈按对象展示，分页与提交及返回依次排列，空列表和异常可恢复', async t => {
  let mode = 'list';
  const { app, requests } = await gameFixture(t, request => {
    const { page } = request.body.arguments as { page: number };
    if (mode === 'error') return businessEnvelope(request.bid, undefined, [{
      title: '', heading: '', text: '查询反馈记录失败，请稍后再试。', buttons: [], advice: []
    }]);
    return businessEnvelope(request.bid, {
      page, pageSize: 5, total: mode === 'empty' ? 0 : 12,
      items: mode === 'list' ? [feedback, { ...feedback, id: 13, isReplied: true }] : []
    });
  });
  for (const [state, page, pattern, commands] of [
    ['list', 2, /第2\/3页 · 共12条/, ['/查看反馈 12', '/查看反馈 13', '/我的反馈 1', '/我的反馈 3', '/提交反馈', '/更多']],
    ['empty', 1, /还没有提交过任何反馈/, ['/提交反馈', '/更多']],
    ['out', 99, /本页暂无反馈/, ['/我的反馈 1', '/提交反馈', '/更多']],
    ['error', 2, /查询反馈记录失败/, ['/我的反馈 2', '/提交反馈', '/更多']]
  ] as const) {
    mode = state;
    const result = await app.runHandler(mine, app.events.privateMessage({ text: `/我的反馈 ${page}`, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, pattern);
    assert.deepEqual(view.commands, [...commands, ...globalNavigationCommands]);
    if (state === 'list') {
      assert.match(view.text, /未回复/);
      assert.match(view.text, /已回复/);
      assert.match(view.text, /提交时间：2026-12-18 16:30:00/);
      assert.ok(!view.text.includes(feedback.content));
    }
    assert.deepEqual(requests.at(-1)?.body.arguments, { page });
  }
  assert.equal(requests.length, 4);
});

test('反馈详情保留完整原文和真实回复状态，无法查看时可返回本人列表', async t => {
  let mode = 'waiting';
  const { app, requests } = await gameFixture(t, request => {
    if (mode === 'refused' || mode === 'invalid') return businessEnvelope(request.bid, undefined, [{
      title: '', heading: '', text: mode === 'invalid' ? '请输入反馈信息ID，格式：/查看反馈 [反馈ID]' : '反馈信息\\反馈id 不存在', buttons: [], advice: []
    }]);
    return businessEnvelope(request.bid, {
      ...feedback, id: mode === 'mismatch' ? 99 : feedback.id,
      isReplied: mode === 'replied' || mode === 'missing',
      reply: mode === 'replied' ? '已记录建议，感谢反馈。' : null,
      categoryName: '建议'
    });
  });
  for (const [state, pattern] of [
    ['waiting', /等待管理员回复/], ['replied', /已记录建议，感谢反馈/],
    ['missing', /已回复，暂无可显示的回复内容/],
    ['refused', /暂时无法查看该反馈/], ['mismatch', /反馈详情加载失败/], ['invalid', /请输入有效的反馈编号/]
  ] as const) {
    mode = state;
    const result = await app.runHandler(detail, app.events.privateMessage({ text: state === 'invalid' ? '/查看反馈' : '/查看反馈 12', platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, pattern);
    assert.deepEqual(view.commands, [...(['refused', 'mismatch'].includes(state)
      ? ['/查看反馈 12', '/提交反馈', '/我的反馈']
      : ['/提交反馈', '/我的反馈']), ...globalNavigationCommands]);
    if (['waiting', 'replied', 'missing'].includes(state)) {
      assert.ok(view.text.includes(feedback.content));
      assert.match(view.text, /提交时间：2026-12-18 16:30:00/);
      assert.match(view.text, /分类：建议/);
    } else {
      assert.ok(!view.text.includes(feedback.content));
    }
    assert.deepEqual(requests.at(-1)?.body.arguments, { feedbackId: state === 'invalid' ? null : 12 });
  }
  assert.equal(requests.length, 6);
});
