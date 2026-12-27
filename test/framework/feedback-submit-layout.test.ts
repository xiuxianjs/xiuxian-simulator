import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import compose from '../../src/response/feedbacks/feedbackGame/res';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());

const categories = [{ id: 1, name: '建议' }, { id: 2, name: '问题' }];
const content = '仅用于测试的反馈内容占位词';
const refusal = (bid: string, text: string) => businessEnvelope(bid, undefined, [{
  title: '', heading: '', text, buttons: [], advice: []
}]);

test('反馈分类、内容输入及旧指令经真实路由展示，直接提交仍为一次请求', async t => {
  let empty = false;
  const { app, requests } = await gameFixture(t, request => {
    const { mode } = request.body.arguments as { mode: string };
    return businessEnvelope(request.bid, mode === 'submit'
      ? { outcome: 'submitted', feedbackId: 12, pendingCount: null }
      : { categories: empty ? [] : categories });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const [text, mode, categoryId, pattern, commands] of [
    ['/提交反馈', 'menu', null, /请选择反馈分类/, ['/提交反馈 1 ', '/提交反馈 2 ', '/我的反馈', '/更多']],
    ['/反馈游戏', 'menu', null, /请选择反馈分类/, ['/提交反馈 1 ', '/提交反馈 2 ', '/我的反馈', '/更多']],
    ['/提交反馈游戏 2', 'selected', 2, /等待输入反馈内容/, ['/提交反馈 2 ', '/提交反馈', '/我的反馈']],
    ['/反馈 999', 'selected', 999, /暂时无法选择该分类/, ['/提交反馈 1 ', '/提交反馈 2 ', '/我的反馈', '/更多']],
    [`/反馈 ${content}`, 'choose', null, /请先选择反馈分类/, ['/提交反馈 1 ', '/提交反馈 2 ', '/我的反馈', '/更多']],
    [`/提交反馈 1 ${content}`, 'submit', 1, /反馈提交成功/, ['/查看反馈 12', '/我的反馈']]
  ] as const) {
    const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, pattern);
    assert.deepEqual(view.commands, [...commands, ...globalNavigationCommands]);
    assert.doesNotMatch(JSON.stringify(result.messages[0].nodes), new RegExp(content));
    if (mode !== 'submit') {
      assert.match(view.text, /10–200 个字符/);
      const buttons = result.messages[0].nodes.flatMap(node => node.type === 'Markdown' ? node.value : [])
        .flatMap(node => node.type === 'MD.blockquote' && Array.isArray(node.value) ? node.value : [node])
        .filter(node => node.type === 'MD.button' && node.options?.data?.endsWith(' '));
      assert.ok(buttons.length > 0);
      for (const button of buttons) {
        assert.ok(button.type === 'MD.button' && button.options?.autoEnter === false);
      }
    }
    assert.deepEqual(requests.at(-1)?.body.arguments, { mode, categoryId, content: ['choose', 'submit'].includes(mode) ? content : '' });
  }
  empty = true;
  const result = await app.runHandler(compose, app.events.privateMessage({ text: '/提交反馈', platform: 'qq-bot' }));
  const view = inspectMessage(result.messages[0].nodes);
  assert.match(view.text, /暂时没有可选分类/);
  assert.deepEqual(view.commands, ['/提交反馈', '/我的反馈', '/更多', ...globalNavigationCommands]);
  assert.equal(requests.length, 7);
});

test('反馈提交校验、审核、每日上限和未知结果均提供安全下一步', async t => {
  let mode = '';
  const { app, requests } = await gameFixture(t, request => {
    if (mode === 'transport') throw new Error(content);
    if (mode === 'http-review') return { code: 'INVALID_ARGUMENT', message: '反馈内容未通过审核，请修改后重试' };
    if (mode === 'http-error') return { code: 'INVALID_ARGUMENT', message: content };
    if (mode === 'bad') return businessEnvelope(request.bid, { outcome: 'submitted', feedbackId: null, pendingCount: null });
    return refusal(request.bid, mode);
  }, () => ['http-review', 'http-error'].includes(mode) ? 400 : 200);
  for (const [reason, pattern, commands] of [
    ['内容不能为空', /反馈校验失败/, ['/提交反馈 1 ', '/我的反馈']],
    ['内容长度不能少于10个字符', /反馈校验失败/, ['/提交反馈 1 ', '/我的反馈']],
    ['内容长度不能超过200个字符', /反馈校验失败/, ['/提交反馈 1 ', '/我的反馈']],
    ['请输入有意义的内容，不能全是数字或特殊字符', /反馈校验失败/, ['/提交反馈 1 ', '/我的反馈']],
    ['内容包含违规词汇，请修改后重试', /反馈校验失败/, ['/提交反馈 1 ', '/我的反馈']],
    ['反馈内容未通过审核，请修改后重试', /反馈校验失败/, ['/提交反馈 1 ', '/我的反馈']],
    ['http-review', /反馈校验失败/, ['/提交反馈 1 ', '/我的反馈']],
    ['分类编号不存在，请重新选择：', /反馈提交未完成/, ['/提交反馈', '/我的反馈']],
    ['反馈内容审核暂不可用，请稍后再试', /反馈提交未完成/, ['/提交反馈', '/我的反馈']],
    ['您今日已有3条未回复的反馈，每日最多提交3条未回复的反馈，请等待管理员回复后再提交新的反馈。', /今日未回复反馈已达上限/, ['/我的反馈', '/更多']],
    ['反馈提交失败，请稍后再试或联系运营。', /反馈提交结果待核对/, ['/我的反馈', '/更多']],
    ['transport', /反馈提交结果待核对/, ['/我的反馈', '/更多']],
    ['bad', /反馈提交结果待核对/, ['/我的反馈', '/更多']],
    ['http-error', /反馈提交结果待核对/, ['/我的反馈', '/更多']],
    [content, /反馈提交结果待核对/, ['/我的反馈', '/更多']]
  ] as const) {
    mode = reason;
    const result = await app.runHandler(compose, app.events.privateMessage({ text: `/提交反馈 1 ${content}`, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, pattern);
    assert.deepEqual(view.commands, [...commands, ...globalNavigationCommands]);
    assert.doesNotMatch(JSON.stringify(result.messages[0].nodes), new RegExp(content));
    assert.deepEqual(requests.at(-1)?.body.arguments, { mode: 'submit', categoryId: 1, content });
  }
  assert.equal(requests.length, 15);
});

test('反馈详情保留第二页，重试同页，旧消息仍可用', async t => {
  const item = { id: 12, content, feedbackTime: '2026-12-10T12:00:00Z', isReplied: false, categoryName: null, reply: null };
  let broken = false;
  const { app } = await gameFixture(t, request => {
    if (request.path.endsWith('/feedback.mine')) {
      return businessEnvelope(request.bid, { items: [item], total: 6, page: 2, pageSize: 5 });
    }
    assert.deepEqual(request.body.arguments, { feedbackId: 12 });
    return businessEnvelope(request.bid, broken ? {} : item);
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const send = async (text: string) => {
    const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    return inspectMessage(result.messages[0].nodes);
  };
  const cmd = '/查看反馈 12 p2';
  assert.ok((await send('/我的反馈 2')).commands.includes(cmd));
  assert.ok((await send('/查看反馈 12')).commands.includes('/我的反馈'));
  const ok = await send(cmd);
  assert.ok(ok.text.includes(content));
  assert.ok(ok.commands.includes('/我的反馈 2'));
  broken = true;
  const failure = await send(cmd);
  assert.ok(failure.commands.includes(cmd));
  assert.ok(failure.commands.includes('/我的反馈 2'));
});
