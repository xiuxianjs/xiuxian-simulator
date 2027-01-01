import startHandler from '../../src/response/start/res';
import guideActionHandler from '../../src/response/guide/action/res';
import guideEnterHandler from '../../src/response/guide/enter/res';
import resGuide from '../../src/response/resGuide';
import { configureOnboardingCommandMatcher } from '../../src/response/onboarding/policy';
import { handleOnboardingResponse } from '../../src/response/onboarding/res';
import { sendOnboardingFollowup } from '../../src/response/onboarding/followup';
import { parseOnboarding } from '../../src/api/bot/onboarding';
import { gameExpose, GAME_EXPOSE_PROTOCOL } from '../../src/expose';
import { Expose } from 'alemonjs';
import assert from 'node:assert/strict';
import { after, test, type TestContext } from 'node:test';
import { createResult, Format, logger, ResultCode, Router, useMessage, shutdownLogger } from 'alemonjs';
import { onboardingContent, sendTeachingMessage, showOnboarding, showOnboardingRecovery } from '../../src/response/onboarding/context';
import type { OnboardingView } from '../../src/api/bot/onboarding';
import type { GameEvent } from '../../src/types/event';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());
const initial: OnboardingView = {
  status: 'active',
  phase: 'profile',
  version: 1,
  title: '宋玉 · 新手教学',
  lines: ['先查看角色'],
  feedback: [],
  actions: [{ label: '查看角色', command: '/我' }]
};
const nextView: OnboardingView = {
  ...initial,
  phase: 'panel',
  version: 2,
  lines: ['继续查看任务'],
  actions: [{ label: '任务面板', command: '/任务面板' }]
};

test('真实教学 Context 隔离其他用户，并携带当前版本提交一次操作', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, nextView));
  await app.mount({ responseContent: onboardingContent });
  const event = app.events.groupMessage({ userId: 'newcomer', text: '/继续引导', platform: 'qq-bot' });
  const opened = await app.invoke(event, () => showOnboarding(event as GameEvent, initial));
  assert.equal(opened.messages.length, 1);
  const other = await app.dispatch(app.events.groupMessage({ userId: 'other', text: '/我', platform: 'qq-bot' }));
  assert.equal(other.context.claimed, false);
  assert.equal(requests.length, 0);
  const continued = await app.dispatch(app.events.groupMessage({ userId: 'newcomer', text: '/我', platform: 'qq-bot' }));
  assert.equal(continued.context.claimed, true);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].path, '/api/v2/robot/business/onboarding.action');
  assert.deepEqual(requests[0].body.arguments, { version: 1, command: '/我' });
  // Inspect the actual sent keyboard without explicit permissions.
  const buttons = continued.messages[0].nodes.flatMap(node =>
    node.type === 'ButtonGroup' || node.type === 'BT.group' ? node.value.flatMap(row => row.value) : []
  );
  const choice = buttons.find(button => button.options?.data === '/任务面板');
  assert.ok(choice);
  assert.equal(choice.options?.type, 'command');
  assert.equal(choice.options?.autoEnter, true);
  assert.equal(choice.options?.rawData?.id, undefined);
  assert.equal(Object.hasOwn(choice.options ?? {}, 'permission'), false);
});

test('虚拟时钟推进 30 分钟后，真实教学 Context 过期且不发送业务请求', async t => {
  const { app, requests } = await gameFixture(t, () => {
    throw new Error('Expired context must not call backend');
  });
  await app.mount({ responseContent: onboardingContent });
  const event = app.events.groupMessage({ text: '/继续引导', platform: 'qq-bot' });
  await app.invoke(event, () => showOnboarding(event as GameEvent, initial));
  await app.clock.advance(30 * 60_000 + 1);
  const expired = await app.dispatch(app.events.groupMessage({ text: '/我', platform: 'qq-bot' }));
  assert.equal(expired.context.claimed, false);
  assert.equal(expired.messages.length, 0);
  assert.equal(requests.length, 0);
});

test('教学按钮发送失败时降级为文字，不重放业务且保留上下文', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, nextView));
  await app.mount({ responseContent: onboardingContent });
  const warn = t.mock.method(logger, 'warn', () => {});
  let attempts = 0;
  app.actions.on('message.send', () => [
    ++attempts === 1 ? createResult(ResultCode.Fail, { code: 123, message: '按钮消息未送达', content: '不写入日志' }, null) : createResult(ResultCode.Ok, '文字送达', { id: `receipt-${attempts}` })
  ]);
  const event = app.events.groupMessage({ text: '/继续引导', platform: 'qq-bot' });
  const opened = await app.invoke(event, () => showOnboarding(event as GameEvent, initial));
  assert.equal(opened.messages.length, 2);
  assert.equal(opened.actions[opened.messages[0].actionIndex].results?.[0].code, ResultCode.Fail);
  assert.equal(opened.actions[opened.messages[1].actionIndex].results?.[0].code, ResultCode.Ok);
  const onboardingWarnings = warn.mock.calls.filter(call => String(call.arguments[0]).startsWith('[onboarding]'));
  assert.deepEqual(onboardingWarnings.map(call => call.arguments), [['[onboarding] 消息未确认送达', {
    platform: 'qq-bot',
    isPrivate: false,
    format: 'bubble',
    receiptCount: 1,
    failedReceipts: [{ code: ResultCode.Fail, error: { code: 123, message: '按钮消息未送达' } }]
  }]]);
  assert.ok(opened.messages[1].text.includes('同一教学进度的文字版'));
  assert.ok(opened.messages[1].text.includes('/我'));
  assert.equal(requests.length, 0);
  const continued = await app.dispatch(app.events.groupMessage({ text: '/我', platform: 'qq-bot' }));
  assert.equal(continued.context.claimed, true);
  assert.equal(requests.length, 1);
});

test('教学气泡已送达时，后续处理失败只记日志，不重复发送', async t => {
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, nextView));
  const warn = t.mock.method(logger, 'warn', () => {});
  const event = app.events.groupMessage({ text: '/继续引导', platform: 'qq-bot' });
  let calls = 0;
  const result = await app.invoke(event, () => sendTeachingMessage(
    event as GameEvent,
    { format: Format.create().addMarkdown(Format.createMarkdown().addText('引导')) },
    ['引导'],
    async () => {
      calls++;
      throw new Error('后续检查失败');
    }
  ));

  assert.equal(result.messages.length, 1);
  assert.equal(calls, 1);
  assert.deepEqual(warn.mock.calls.map(call => call.arguments), [['[onboarding] 消息送达后的处理异常', {
    platform: 'qq-bot',
    isPrivate: false,
    format: 'bubble',
    error: { code: undefined, message: '后续检查失败' }
  }]]);
});

 test('私聊教学按钮自动发送指令且不限制 QQ 客户端用户白名单，发送后沿用真实 Context', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, nextView));
  await app.mount({ responseContent: onboardingContent });
  const event = app.events.privateMessage({ userId: 'private-openid', text: '/继续引导', platform: 'qq-bot' });
  const opened = await app.invoke(event, () => showOnboarding(event as GameEvent, initial));
  assert.equal(opened.actions[opened.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  const buttons = opened.messages[0].nodes.flatMap(node =>
    node.type === 'ButtonGroup' || node.type === 'BT.group' ? node.value.flatMap(row => row.value) : []
  );
  assert.equal(buttons.length, 2);
  for (const button of buttons) {
    assert.equal(button.options?.type, 'command');
    assert.equal(button.options?.autoEnter, true);
    assert.equal(Object.hasOwn(button.options ?? {}, 'permission'), false);
    assert.equal(button.options?.rawData?.id, undefined);
  }
  assert.equal(requests.length, 0);
  const continued = await app.dispatch(app.events.privateMessage({ userId: 'private-openid', text: '/我', platform: 'qq-bot' }));
  assert.equal(continued.context.claimed, true);
  assert.deepEqual(requests[0].body.arguments, { version: 1, command: '/我' });
});


test('系统恢复气泡在无 AI 时提供可执行入口，不重复业务', async t => {
  const { app, requests } = await gameFixture(t, () => { throw new Error('Recovery must not call backend'); });
  const event = app.events.groupMessage({ text: '/继续引导', platform: 'qq-bot' });
  const result = await app.invoke(event, () => showOnboardingRecovery(event as GameEvent, new Error('进度读取暂时失败')));
  assert.equal(requests.length, 0);
  assert.equal(result.messages.length, 1);
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  assert.ok(result.messages[0].text.includes('系统 · 操作暂未确认'));
  assert.ok(result.messages[0].text.includes('先核对当前进度，避免重复操作。'));
  const commands = result.messages[0].nodes.flatMap(node =>
    node.type === 'Markdown' ? node.value.filter(part => part.type === 'MD.button').map(part => part.options?.data) : []
  );
  assert.deepEqual(commands, ['/继续引导', '/退出引导']);
});


test('新系统标题与历史宋玉标题均直接展示原进度和动作', async t => {
  const { app, requests } = await gameFixture(t, () => { throw new Error('Rendering must not call backend'); });
  await app.mount({ responseContent: onboardingContent });
  for (const title of ['系统 · 新手教学', '宋玉 · 新手教学']) {
    const event = app.events.groupMessage({ text: '/继续引导', platform: 'qq-bot' });
    const result = await app.invoke(event, () => showOnboarding(event as GameEvent, { ...initial, title }));
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    assert.ok(result.messages[0].text.includes(title));
    assert.ok(result.messages[0].text.includes('先查看角色'));
    const commands = result.messages[0].nodes.flatMap(node =>
      node.type === 'ButtonGroup' || node.type === 'BT.group' ? node.value.flatMap(row => row.value.map(button => button.options?.data)) : []
    );
    assert.deepEqual(commands, ['/我', '/退出引导']);
  }
  assert.equal(requests.length, 0);
});

test('十多个境界分支用 Markdown input 展示，选择后回到小组按钮且绑定原版本', async t => {
  const menu: OnboardingView = {
    ...initial, phase: 'milestone.meridians', version: 12, title: '系统 · 新境界功能',
    branchMenu: { lines: ['选择分支学习'], items: Array.from({ length: 12 }, (_, i) => ({ id: `feature-${i}`, name: `功能${i}`, description: `功能${i}说明`, command: `/继续引导 12 feature-${i}`, learned: i === 0 })) }
  };
  const detail: OnboardingView = { ...initial, phase: menu.phase, version: 13, title: '系统 · 功能3', actions: [{ label: '已读本分支', command: '/继续引导 13 done' }, { label: '返回功能目录', command: '/继续引导 13 menu' }] };
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, detail));
  await app.mount({ responseContent: onboardingContent });
  const event = app.events.groupMessage({ text: '/继续引导', platform: 'qq-bot' });
  const opened = await app.invoke(event, () => showOnboarding(event as GameEvent, menu));
  assert.equal(opened.actions[opened.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  assert.ok(!opened.messages[0].nodes.some(node => node.type === 'ButtonGroup' || node.type === 'BT.group'));
  const nodes = JSON.stringify(opened.messages[0].nodes);
  for (const item of menu.branchMenu!.items.slice(0, 6)) assert.ok(nodes.includes(item.command));
  for (const item of menu.branchMenu!.items.slice(6)) assert.ok(!nodes.includes(item.command));
  const pageCommand = nodes.match(/\/引导目录分页 [a-f0-9]{12} 2/u)?.[0];
  assert.ok(pageCommand);
  const pageEvent = app.events.groupMessage({ text: pageCommand, platform: 'qq-bot' });
  await app.dispatch(pageEvent);
  assert.equal(requests.length, 0, 'Context must pass pagination without a gameplay query');
  const pageTwo = await app.invoke(pageEvent, () => handleOnboardingResponse(pageEvent as GameEvent, () => assert.fail('pagination belongs to plugin')));
  for (const item of menu.branchMenu!.items.slice(6)) assert.ok(JSON.stringify(pageTwo.messages[0].nodes).includes(item.command));
  assert.equal(requests.length, 0);
  assert.ok(nodes.includes('MD.button'));
  assert.ok(nodes.includes('MD.blockquote'));
  const selected = await app.dispatch(app.events.groupMessage({ text: '/继续引导 12 feature-9', platform: 'qq-bot' }));
  assert.equal(selected.context.claimed, true);
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].body.arguments, { version: 12, command: '/继续引导 12 feature-9' });
  assert.ok(selected.messages[0].nodes.some(node => node.type === 'ButtonGroup' || node.type === 'BT.group'));
});


test('突破回执后的分支目录不请求第二次业务，不生成大键盘', async t => {
  const menu: OnboardingView = { ...initial, phase: 'milestone.meridians', version: 8,
    branchMenu: { lines: ['选择分支'], items: Array.from({ length: 12 }, (_, i) => ({ id: `feature-${i}`, name: `新功能${i}`, description: '功能说明', command: `/继续引导 8 feature-${i}`, learned: false })) }
  };
  const { app, requests } = await gameFixture(t, () => { throw new Error('Followup must not request gameplay'); });
  await app.mount({ responseContent: onboardingContent });
  const event = app.events.groupMessage({ text: '/突破', platform: 'qq-bot' });
  const result = await app.invoke(event, () => sendOnboardingFollowup(event as GameEvent, { onboarding: menu }, '突破结果', Format.createMarkdown().addText('本次实际结算回执')));
  assert.equal(result.value, true);
  assert.equal(requests.length, 0);
  assert.ok(result.messages[0].text.includes('本次实际结算回执'));
  assert.ok(!result.messages[0].nodes.some(node => node.type === 'ButtonGroup' || node.type === 'BT.group'));
  for (const item of menu.branchMenu!.items.slice(0, 6)) assert.ok(JSON.stringify(result.messages[0].nodes).includes(item.command));
  for (const item of menu.branchMenu!.items.slice(6)) assert.ok(!JSON.stringify(result.messages[0].nodes).includes(item.command));
  assert.match(JSON.stringify(result.messages[0].nodes), /引导目录分页 [a-f0-9]{12} 2/u);
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
});

test('AI Expose 保留结构化分支目录和原指令，旧版响应仍可解析', async t => {
  const menu: OnboardingView = { ...initial, phase: 'milestone.master', version: 8,
    branchMenu: { lines: ['选择分支'], items: [{ id: 'master', name: '师门', description: '先认识师门', command: '/继续引导 8 master', learned: false }] }
  };
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, menu));
  await app.mount({ expose: gameExpose }, undefined, 'xiuxian-game');
  const event = app.events.groupMessage({ text: '看看新境界功能', platform: 'qq-bot' });
  const result = await app.invoke(event, () => Expose.create().call(GAME_EXPOSE_PROTOCOL, 'xiuxian-game', 'get_onboarding', {}), 'ai-plugin');
  assert.equal(result.value.ok, true);
  if (result.value.ok) {
    const value = result.value.data as { result: OnboardingView; presentation: { text: string } };
    assert.deepEqual(value.result.branchMenu, menu.branchMenu);
    assert.ok(value.presentation.text.includes('/继续引导 8 master'));
  }
  assert.equal(parseOnboarding(initial).branchMenu, undefined);
  assert.deepEqual(result.messages, []);
});


test('Markdown 分支指令在教学 Context 不存在时仍走正式响应入口', async t => {
  const detail: OnboardingView = { ...initial, phase: 'milestone.master', version: 6,
    actions: [{ label: '已读本分支', command: '/继续引导 6 done' }, { label: '返回目录', command: '/继续引导 6 menu' }] };
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, detail));
  await app.mount({ responseContent: onboardingContent });
  const event = app.events.groupMessage({ text: '/继续引导 5 teams', platform: 'qq-bot' });
  const result = await app.invoke(event, () => handleOnboardingResponse(event as GameEvent, () => { throw new Error('Owned branch must not pass'); }));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].path, '/api/v2/robot/business/onboarding.action');
  assert.deepEqual(requests[0].body.arguments, { version: 5, command: '/继续引导 5 teams' });
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
});

test('分支玩法交接保存进度后关闭教学 Context，真实入口不再提交为教学动作', async t => {
  const detail: OnboardingView = { ...initial, phase: 'milestone.meridians', version: 9,
    title: '系统 · 经络', lines: ['先看真气、次数和进度'],
    entries: [{ label: '打开玩法入口', command: '/继续引导 9 play' }],
    actions: [{ label: '查看实际状态', command: '/经络' }, { label: '返回目录', command: '/继续引导 9 menu' }] };
  const handoff: OnboardingView = { ...initial, status: 'completed', phase: 'milestone-handoff', version: 10,
    lines: ['介绍进度已保存，这一步尚未执行玩法或发放奖励。'],
    actions: [{ label: '打开经络', command: '/经络' }, { label: '返回分支目录', command: '/继续引导' }] };
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, handoff));
  await app.mount({ responseContent: onboardingContent });
  const event = app.events.groupMessage({ text: '/继续引导', platform: 'qq-bot' });
  const opened = await app.invoke(event, () => showOnboarding(event as GameEvent, detail));
  assert.ok(JSON.stringify(opened.messages[0].nodes).includes('/继续引导 9 play'));
  assert.equal(opened.actions[opened.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  const saved = await app.dispatch(app.events.groupMessage({ text: '/继续引导 9 play', platform: 'qq-bot' }));
  assert.deepEqual(requests[0].body.arguments, { version: 9, command: '/继续引导 9 play' });
  assert.ok(saved.messages[0].text.includes('尚未执行玩法'));
  assert.ok(JSON.stringify(saved.messages[0].nodes).includes('/经络'));
  assert.equal(saved.actions[saved.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  const entered = await app.dispatch(app.events.groupMessage({ text: '/经络', platform: 'qq-bot' }));
  assert.equal(entered.context.claimed, false);
  assert.equal(requests.length, 1);
  assert.equal(entered.messages.length, 0);
});

for (const phase of ['chapter','milestone.meridians']) test(phase+' 允许未列入教学动作的真实游戏指令继续事件链', async t => {
  configureOnboardingCommandMatcher(event => event.MessageText === '/冲脉');
  t.after(() => configureOnboardingCommandMatcher(undefined));
  const { app, requests } = await gameFixture(t, () => { throw new Error('Optional teaching must not intercept gameplay'); });
  await app.mount({ responseContent: onboardingContent });
  const downstream = Router.create();
  downstream.res({ events: ['message.create'] }, async () => async () => {
    const [message] = useMessage();
    await message.send({ format: Format.create().addText('原玩法事件链已执行') });
  });
  await app.mount({ responseRouter: downstream.define }, undefined, 'game-route');
  const event = app.events.groupMessage({ text: '/继续引导', platform: 'qq-bot' });
  await app.invoke(event, () => showOnboarding(event as GameEvent, { ...initial, phase }));
  const result = await app.dispatch(app.events.groupMessage({ text: '/冲脉', platform: 'qq-bot' }));
  assert.equal(result.messages[0].text, '原玩法事件链已执行');
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  assert.equal(requests.length, 0);
});

test('回顾入口随原结算一同展示并通过最新版本切换目录，AI 契约保留导航', async t => {
  const menu: OnboardingView = { ...initial, phase: 'milestone.market', version: 8,
    entries: [{ label: '回看已开放功能', command: '/继续引导 8 history' }],
    branchMenu: { lines: ['已读不代表完成玩法'], items: [{ id: 'market', name: '交易所', description: '先看商品再比价', command: '/继续引导 8 market', learned: false }] } };
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, menu));
  await app.mount({ responseContent: onboardingContent, expose: gameExpose }, undefined, 'xiuxian-game');
  const event = app.events.groupMessage({ text: '/突破', platform: 'qq-bot' });
  const shown = await app.invoke(event, () => sendOnboardingFollowup(event as GameEvent, { onboarding: menu }, '突破结果', Format.createMarkdown().addText('原突破回执')), 'xiuxian-game');
  assert.equal(requests.length, 0);
  assert.ok(JSON.stringify(shown.messages[0].nodes).includes('/继续引导 8 history'));
  assert.ok(shown.messages[0].text.includes('原突破回执'));
  assert.equal(shown.actions[shown.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  await app.dispatch(app.events.groupMessage({ text: '/继续引导 8 history', platform: 'qq-bot' }));
  assert.deepEqual(requests[0].body.arguments, { version: 8, command: '/继续引导 8 history' });
  const result = await app.invoke(event, () => Expose.create().call(GAME_EXPOSE_PROTOCOL, 'xiuxian-game', 'get_onboarding', {}), 'ai-plugin');
  assert.equal(result.value.ok, true);
  if (result.value.ok) {
    const output = result.value.data as { result: OnboardingView; presentation: { text: string } };
    assert.deepEqual(output.result.entries, menu.entries);
    assert.ok(output.presentation.text.includes('/继续引导 8 history'));
  }
  assert.throws(() => parseOnboarding({ ...menu, entries: [{ label: '损坏入口', command: '长'.repeat(81) }] }));
});

test('AI 交接后手动进入玩法不被旧教学 Context 吞掉，同版查询仍可继续教学', async t => {
  for (const advanced of [false, true]) {
    const detail: OnboardingView = { ...initial, phase: 'milestone.master', version: 9,
      actions: [{ label: '查看实际状态', command: '/我的师门' }, { label: '返回目录', command: '/继续引导 9 menu' }] };
    const paused: OnboardingView = { ...detail, status: 'completed', phase: 'milestone-free', version: 10 };
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid,
      request.path.endsWith('onboarding.view') ? (advanced ? paused : detail) : nextView));
    await app.mount({ responseContent: onboardingContent });
    const downstream = Router.create();
    downstream.res({ events: ['message.create'] }, async () => async () => {
      const [message] = useMessage();
      await message.send({ format: Format.create().addText('原师门入口已执行') });
    });
    await app.mount({ responseRouter: downstream.define }, undefined, 'game-route');
    const event = app.events.groupMessage({ text: '/继续引导', platform: 'qq-bot' });
    await app.invoke(event, () => showOnboarding(event as GameEvent, detail));
    const result = await app.dispatch(app.events.groupMessage({ text: '/我的师门', platform: 'qq-bot' }));
    assert.equal(requests[0].path, '/api/v2/robot/business/onboarding.view');
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    if (advanced) {
      assert.equal(requests.length, 1);
      assert.equal(result.messages[0].text, '原师门入口已执行');
    } else {
      assert.equal(requests.length, 2);
      assert.deepEqual(requests[1].body.arguments, { version: 9, command: '/我的师门' });
      assert.ok(result.messages[0].text.includes('继续查看任务'));
    }
  }
});

test('AI 正式 Expose 逐步选择、交接、恢复并回看旧分支，保留原命令且不直接执行玩法', async t => {
  const menu = (version: number, history = false): OnboardingView => ({ ...initial, phase: 'milestone.market', version,
    title: history ? '系统 · 已开放功能回顾' : '系统 · 新境界功能',
    entries: [{ label: history ? '返回本境界目录' : '回看已开放功能', command: `/继续引导 ${version} ${history ? 'current' : 'history'}` }],
    branchMenu: { lines: ['已读只记录介绍进度'], items: [{ id: history ? 'master' : 'market', name: history ? '师门' : '交易所', description: '选择分支学习', command: `/继续引导 ${version} ${history ? 'master' : 'market'}`, learned: history }] } });
  const views: OnboardingView[] = [menu(20), menu(21, true),
    { ...initial, phase: 'milestone.market', version: 22, title: '系统 · 师门', entries: [{ label: '打开玩法入口', command: '/继续引导 22 play' }],
      actions: [{ label: '已读本分支', command: '/继续引导 22 done' }, { label: '返回目录', command: '/继续引导 22 menu' }] },
    { ...initial, status: 'completed', phase: 'milestone-handoff', version: 23, title: '系统 · 前往师门',
      actions: [{ label: '打开师门', command: '/我的师门' }, { label: '返回分支目录', command: '/继续引导' }] }, menu(24, true)];
  let index = 0;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, views[index++]));
  await app.mount({ expose: gameExpose }, undefined, 'xiuxian-game');
  const steps = [
    { action: 'get_onboarding', args: {} },
    { action: 'perform_onboarding_action', args: { version: 20, command: '/继续引导 20 history', intentId: 'history' } },
    { action: 'perform_onboarding_action', args: { version: 21, command: '/继续引导 21 master', intentId: 'master' } },
    { action: 'perform_onboarding_action', args: { version: 22, command: '/继续引导 22 play', intentId: 'play' } },
    { action: 'resume_onboarding', args: { intentId: 'return' } }
  ];
  for (const [i, step] of steps.entries()) {
    const event = app.events.groupMessage({ text: step.action, messageId: `ai-branch-${i}`, platform: 'qq-bot' });
    const output = await app.invoke(event, () => Expose.create().call(GAME_EXPOSE_PROTOCOL, 'xiuxian-game', step.action, step.args), 'ai-plugin');
    assert.equal(output.value.ok, true);
    if (output.value.ok) {
      const data = output.value.data as { result: OnboardingView; presentation: { text: string } };
      assert.deepEqual(data.result, views[i]);
      assert.ok(data.presentation.text.includes(views[i].title));
      for (const entry of views[i].entries ?? []) assert.ok(data.presentation.text.includes(entry.command));
      if (i === 3) assert.ok(data.presentation.text.includes('/我的师门'));
    }
    assert.deepEqual(output.messages, []);
  }
  assert.equal(requests.length, 5);
  assert.deepEqual(requests.slice(1, 4).map(request => request.body.arguments), steps.slice(1, 4).map(step => ({ version: step.args.version, command: step.args.command })));
  assert.ok(requests.every(request => /onboarding\.(view|action)$/.test(request.path)));
  assert.equal(requests[4].body.messageText, '/继续引导');
});

test('分支真实入口一次交给原玩法，不发送交接气泡或教学写请求', async t => {
  const { app, requests } = await gameFixture(t, () => { throw new Error('Direct entry must use the original route'); });
  await app.mount({ responseContent: onboardingContent });
  const downstream = Router.create();
  downstream.res({ events: ['message.create'] }, async () => async () => {
    const [message] = useMessage();
    await message.send({ format: Format.create().addText('交易所面板') });
  });
  await app.mount({ responseRouter: downstream.define }, undefined, 'game-route');
  const event = app.events.groupMessage({ text: '/继续引导', platform: 'qq-bot' });
  await app.invoke(event, () => showOnboarding(event as GameEvent, {
    ...initial, phase: 'milestone.market', entries: [{ label: '查看交易所', command: '/交易所' }],
    actions: [{ label: '返回目录', command: '/继续引导 1 menu' }]
  }));
  const result = await app.dispatch(app.events.groupMessage({ text: '/交易所', platform: 'qq-bot' }));
  assert.equal(result.messages.length, 1);
  assert.equal(result.messages[0].text, '交易所面板');
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  assert.equal(requests.length, 0);
});

test('注册成功只发送角色与引气预览，等待玩家选择', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, { code: 'OK', data: { playerName: '青禾' } }));
  const run = await app.runHandler(startHandler, app.events.groupMessage({ text: '/我是 青禾 女', platform: 'qq-bot' }));
  assert.equal(run.messages.length, 1);
  assert.equal(run.actions[run.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  assert.match(run.messages[0].text, /角色已创建/);
  assert.match(run.messages[0].text, /当前境界：凡人/);
  assert.match(run.messages[0].text, /更名卡 ×1、改性卡 ×1、灵晶 ×1600/);
  assert.match(run.messages[0].text, /道号：青禾/);
  const nodes = JSON.stringify(run.messages[0].nodes);
  assert.match(nodes, /引气入体/);
  assert.match(nodes, /\/引气入体/);
  const buttons = run.messages[0].nodes.flatMap(node =>
    node.type === 'ButtonGroup' || node.type === 'BT.group' ? node.value.flatMap(row => row.value) : []
  );
  assert.equal(buttons.find(button => button.options?.data === '/引气入体')?.options?.autoEnter, true);
  assert.doesNotMatch(nodes, /跳过引导/);
  assert.doesNotMatch(nodes, /\/继续|跳过剧情/);
  assert.doesNotMatch(run.messages[0].text, /序章|黑雾/);
  assert.equal(requests.length, 1);
});

test('引气按钮和旧序章按钮都只请求一次引气结算', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {}));
  for (const text of ['/跳过引导', '/继续']) {
    const result = await app.runHandler(guideActionHandler, app.events.groupMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
  }
  const arrived = await app.runHandler(guideEnterHandler, app.events.groupMessage({ text: '/引气入体', platform: 'qq-bot' }));
  assert.deepEqual(arrived.errors, []);
  assert.deepEqual(requests.map(request => request.path), [
    '/api/v2/robot/business/guide.skip',
    '/api/v2/robot/business/guide.skip',
    '/api/v2/robot/business/guide.enter'
  ]);
  assert.equal(requests[2].body.messageText, '/引气入体');
});

test('引气入体回执 entered 会接上修行指引', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, initial));
  await app.mount({ responseContent: onboardingContent });
  const event = app.events.groupMessage({ text: '/引气入体', platform: 'qq-bot' });
  const result = await app.invoke(event, () =>
    resGuide(event as GameEvent, {
      reason: 'GUIDE',
      replies: [{}],
      guide: {
        action: 'entered',
        presentation: { title: '仙途初启', heading: '', text: '当前境界：炼气一层', showActionBar: false, advice: [] }
      }
    } as never)
  );
  assert.equal(requests[0].path, '/api/v2/robot/business/onboarding.view');
  assert.ok(result.messages.some(message => message.text.includes('先查看角色')), JSON.stringify(result.messages.map(message => message.text)));
});

test('角色已建档但引导待补时发送恢复按钮', async t => {
  const text = '存档已保留。暂时无法完成新手引导初始化，可再次重试。';
  const { app, requests } = await gameFixture(t, request =>
    businessEnvelope(request.bid, undefined, [{
      title: '角色已创建',
      heading: '', advice: [],
      text,
      blocks: [{ text, quoted: true }],
      buttons: [{ label: '重试初始化', command: '/我是' }, { label: '查看角色', command: '/我' }]
    }])
  );
  const run = await app.runHandler(startHandler, app.events.groupMessage({ text: '/我是 青禾 女', platform: 'qq-bot' }));
  assert.equal(run.messages.length, 1);
  const sent = run.messages[0];
  assert.equal(run.actions[sent.actionIndex].results?.[0].code, ResultCode.Ok);
  assert.match(sent.text, /角色已创建/);
  assert.match(sent.text, /存档已保留/);
  const nodes = JSON.stringify(sent.nodes);
  assert.match(nodes, /重试初始化/);
  assert.match(nodes, /"\/我是"/);
  // FormatGui de-duplicates the /我 link against the shared home button.
  const home = sent.nodes.flatMap(node =>
    node.type === 'ButtonGroup' || node.type === 'BT.group' ? node.value.flatMap(row => row.value) : []
  ).filter(button => button.options?.data === '/我');
  assert.equal(home.length, 1);
  assert.equal(home[0].value, '我');
  assert.equal(requests.length, 1);
});

test('精简按钮文案后的操作回执降级仍保留完整指令', async t => {
  const { app, requests } = await gameFixture(t, () => { throw new Error('Rendering must not execute gameplay'); });
  let count = 0;
  app.actions.on('message.send', () => [++count === 1 ? createResult(ResultCode.Fail, '失败', null) : createResult(ResultCode.Ok, '成功', { id: 'plain' })]);
  const event = app.events.groupMessage({ text: '/出关', platform: 'qq-bot' });
  const run = await app.invoke(event, () => sendOnboardingFollowup(event as GameEvent, {
    onboarding: { ...initial, status: 'completed', phase: 'completed', actions: [{ label: '查看突破条件', command: '/我的境界' }] }
  }, '出关', Format.createMarkdown().addText('修为已入账：20')));
  assert.equal(run.messages.length, 2);
  assert.match(run.messages[1].text, /查看突破条件 · \/我的境界/);
  assert.match(run.messages[1].text, /修为已入账：20/);
  assert.equal(run.actions[run.messages[1].actionIndex].results?.[0].code, ResultCode.Ok);
  assert.equal(requests.length, 0);
});

function captureTeachingEvents(t: TestContext) {
  const batches: Record<string, unknown>[] = [];
  const fetch = globalThis.fetch;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (!String(url).startsWith('https://analytics.invalid/')) return fetch(url, init);
    const batch = JSON.parse(String(init.body));
    batches.push(...batch.events);
    return new Response(JSON.stringify({ code: 0, data: { received: batch.events.length } }));
  });
  return batches;
}

test('注册后的引气预览复用一次身份解析，气泡发送失败只补发文字', async t => {
  const { app, requests } = await gameFixture(t, request => {
    if (request.path.endsWith('/identity')) {
      return { bid: request.bid, account: { status: 'registered', playerId: 42 } };
    }
    const response = businessEnvelope(request.bid, { code: 'OK', data: { playerName: '青禾' } });
    return { ...response, middleware: { outcome: 'allow', reason: 'UNREGISTERED', replies: [], contextWarnings: [],
      identity: { bid: request.bid, account: { status: 'unregistered', playerId: null } } } };
  }, 200, { analytics_api_url: 'https://analytics.invalid', analytics_api_key: 'offline-key' });
  const batches = captureTeachingEvents(t);
  let attempts = 0;
  app.actions.on('message.send', () => [++attempts === 1
    ? createResult(ResultCode.Fail, 'rejected', null)
    : createResult(ResultCode.Ok, 'sent', { id: 'receipt' })]);
  const event = app.events.groupMessage({ text: '/我是 青禾 女', platform: 'qq-bot' });
  Object.assign(event, { BotId: '100017' });
  const run = await app.runHandler(startHandler, event);
  assert.equal(run.messages.length, 2);
  assert.match(run.messages[1].text, /引气入体/);
  assert.equal(run.actions[run.messages[1].actionIndex].results?.[0].code, ResultCode.Ok);
  // Allow the loopback identity response to settle before advancing the analytics timer.
  const { setTimeout: delay } = await import('node:timers/promises');
  for (let turn = 0; turn < 50 && !batches.length; turn++) {
    await delay(5);
    if (requests.length === 2) t.mock.timers.tick(8000);
  }
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.deepEqual(requests.map(r => r.path.split('/').at(-1)), ['account.register', 'identity']);
  assert.deepEqual(batches.map(e => [e.action ?? e.feature_name, e.uid, e.result ?? e.success]), [
    ['创建角色', 42, true], ['onboarding_screen',42,'success'], ['onboarding_button_render',42,'success'], ['onboarding_bubble_delivery', 42, 'fail'], ['onboarding_text_delivery', 42, 'success']
  ]);
  assert.ok(!JSON.stringify(batches).includes('青禾'));
});

test('引气后签到与查看首章自动发送，教学指令只上报一次，降级回执分开记录', async t => {
  const checkin = { ...initial, phase: 'checkin', actions: [{ label: '领取今日补给', command: '/签到' }] };
  const chapter = { ...nextView, outcome: 'success', screen: 'chapter', phase: 'chapter', actions: [{ label: '查看首章关卡', command: '/查看主线 1' }] };
  let advanced = false;
  const { app, requests } = await gameFixture(t, request => {
    if (request.path.endsWith('action')) advanced = true;
    return businessEnvelope(request.bid, advanced ? chapter : checkin);
  }, 200,
    { analytics_api_url: 'https://analytics.invalid', analytics_api_key: 'offline-key' });
  await app.mount({ responseContent: onboardingContent });
  const batches = captureTeachingEvents(t);
  const message = (text: string) => Object.assign(app.events.groupMessage({ text, platform: 'qq-bot' }), { BotId: '100017' });
  const event = message('/引气入体');
  const opened = await app.invoke(event, () => resGuide(event as GameEvent, {
    reason: 'GUIDE', identity: { account: { playerId: 1 } },
    replies: [{}], guide: { action: 'entered', presentation: { text: '当前境界：炼气一层' } }
  } as never));
  assert.equal(opened.actions[opened.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  const buttons = opened.messages[0].nodes.flatMap(node =>
    node.type === 'ButtonGroup' || node.type === 'BT.group' ? node.value.flatMap(row => row.value) : []
  );
  const check = buttons.find(button => button.options?.data === '/签到');
  assert.equal(check?.options?.autoEnter, true);
  let attempts = 0;
  app.actions.on('message.send', () => [++attempts !== 2
    ? createResult(ResultCode.Fail, 'private-reason', null)
    : createResult(ResultCode.Ok, 'sent', { id: 'receipt' })]);
  const result = await app.dispatch(message(String(check?.options?.data)));
  assert.equal(result.context.claimed, true);
  assert.equal(attempts, 2);
  assert.ok(result.messages[1].text.includes('/查看主线 1'));
  const choices = result.messages[0].nodes.flatMap(node =>
    node.type === 'ButtonGroup' || node.type === 'BT.group' ? node.value.flatMap(row => row.value) : []
  );
  assert.equal(choices.find(b => b.options?.data === '/查看主线 1')?.options?.autoEnter, true);
  configureOnboardingCommandMatcher(event => event.MessageText === '/冲脉');
  t.after(() => configureOnboardingCommandMatcher(undefined));
  const ordinary = await app.dispatch(message('/冲脉'));
  // Context matched, then passed the command to the ordinary router.
  assert.equal(attempts, 2);
  assert.equal(ordinary.messages.length, 0);
  assert.deepEqual(requests.map(r => r.path.split('/').at(-1)), ['onboarding.view', 'onboarding.action']);
  t.mock.timers.tick(8000);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.deepEqual(batches.filter(e => e.feature_name).map(e => [e.feature_name, e.uid, e.success]), [['签到', 1, true]]);
  assert.deepEqual(batches.filter(e => e.action).map(e => [e.action, e.category, e.result, e.uid]), [
    ['onboarding_arrival', '教学/entered', 'success', 1],
    ['onboarding_screen','教学/checkin','success',1], ['onboarding_button_render','教学/checkin','success',1],
    ['onboarding_bubble_delivery', '教学/checkin', 'success', 1],
    ['onboarding_button_action','教学/checkin','success',1],
    ['onboarding_operation', '教学/checkin', 'success', 1],
    ['onboarding_first_battle_offer','教学/chapter','fail',1],
    ['onboarding_screen','教学/chapter','success',1], ['onboarding_button_render','教学/chapter','success',1],
    ['onboarding_bubble_delivery', '教学/chapter', 'fail', 1],
    ['onboarding_text_delivery', '教学/chapter', 'success', 1],
  ]);
  assert.ok(!JSON.stringify(batches).includes('private-reason'));
});

test('教学自动发送仅允许完整匹配，突破、消耗和参数变体保留原确认方式', async t => {
  const { app, requests } = await gameFixture(t, () => ({}));
  const event = app.events.groupMessage({ text: '/继续引导', platform: 'qq-bot' });
  await app.mount({ responseContent: onboardingContent });
  const commands = ['/我的境界', '/突破', '/服用 精力丹 1', '/签到 额外参数'];
  const result = await app.invoke(event, () => showOnboarding(event as GameEvent, {
    ...initial, actions: commands.map(command => ({ command, label: command.slice(1) }))
  }));
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  const buttons = result.messages[0].nodes.flatMap(node =>
    node.type === 'ButtonGroup' || node.type === 'BT.group' ? node.value.flatMap(row => row.value) : []
  );
  assert.deepEqual(buttons.map(b => b.options?.autoEnter), [true, false, false, false, true]);
  assert.equal(requests.length, 0);
});

test('V2 注册前提示只记录匿名阶段，填写道号不自动发送，性别平级确认', async t => {
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, request.body.messageText === '/踏入仙途'
    ? { code: 'NEED_NAME' } : { code: 'NEED_GENDER', data: { playerName: '清霜' } }));
  const info = t.mock.method(logger, 'info', () => {});
  for (const text of ['/踏入仙途', '/我是 清霜']) {
    const result = await app.runHandler(startHandler, app.events.groupMessage({ text, platform: 'qq-bot' }));
    const buttons = result.messages[0].nodes.flatMap(node =>
      node.type === 'ButtonGroup' || node.type === 'BT.group' ? node.value.flatMap(row => row.value) : []
    );
    if (text === '/踏入仙途') {
      assert.match(result.messages[0].text, /请输入你的道号/);
      assert.deepEqual(buttons.map(b => b.options?.autoEnter), [false]);
    } else {
      assert.deepEqual(buttons.map(b => b.options?.autoEnter), [true, true, false]);
      assert.deepEqual(buttons.slice(0, 2).map(b => b.options?.data), ['/我是 清霜 女', '/我是 清霜 男']);
    }
  }
  const logs = info.mock.calls.filter(c => c.arguments[0] === '[onboarding] anonymous').map(c => c.arguments[1]);
  assert.equal(logs.length, 3);
  assert.doesNotMatch(JSON.stringify(logs), /清霜/);
});

test('V2 连过三关的真实 QQ 按钮、逐步操作与送达回执', async t => {
  const commands = ['/签到', '/查看主线 1', '/主线挑战 1-1', '/主线挑战 1-2', '/主线挑战 1-3', '/领取宝箱 1', '/主线扫荡 1-1 5', '/我的境界', '/突破'];
  const screens = ['checkin', 'chapter', 'explore_0', 'explore_1', 'explore_2', 'explore_3', 'farm', 'realm', 'break', 'breakthrough_done'];
  const view = (i: number): OnboardingView => ({
    ...initial, phase: i === 9 ? 'rest' : screens[i].split('_')[0], screen: screens[i],
    title: i === 9 ? '突破成功' : '引导', version: i + 1, status: i === 9 ? 'soft' : 'active',
    outcome: i ? 'success' : undefined, stars: i >= 3 && i <= 5 ? 3 : undefined,
    actions: [{ label: '确认', command: commands[i] ?? '/闭关' }]
  });
  let index = 0;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, view(++index)), 200,
    { analytics_api_url: 'https://analytics.invalid', analytics_api_key: 'offline-key' });
  await app.mount({ responseContent: onboardingContent });
  const batches = captureTeachingEvents(t);
  const event = (text: string) => Object.assign(app.events.groupMessage({ text, platform: 'qq-bot' }), { BotId: '100017', uid: 1 });
  const start = event('/引气入体');
  const opened = await app.invoke(start, () => showOnboarding(start as GameEvent, view(0)));
  let message = opened.messages[0];
  for (const command of commands) {
    const buttons = message.nodes.flatMap(node => node.type === 'ButtonGroup' || node.type === 'BT.group' ? node.value.flatMap(row => row.value) : []);
    assert.equal(buttons.find(b => b.options?.data === command)?.options?.autoEnter, true, command);
    const result = await app.dispatch(event(command));
    assert.equal(result.context.claimed, true, command);
    message = result.messages[0];
  }
  assert.match(message.text, /突破成功/);
  assert.doesNotMatch(JSON.stringify(message.nodes), /\/闭关/);
  assert.deepEqual(requests.map(r => r.body.arguments), commands.map((command, i) => ({ version: i + 1, command })));
  t.mock.timers.tick(8000);
  await new Promise<void>(resolve => setImmediate(resolve));
  const operations = batches.filter(e => e.action === 'onboarding_operation');
  assert.deepEqual(operations.map(e => e.category), ['checkin','chapter','challenge_1','challenge_2','challenge_3','claim','sweep','realm','breakthrough'].map(step => '教学/' + step));
  assert.equal(JSON.parse(String(operations[6].detail)).times, 5);
  assert.equal(JSON.parse(String(operations[3].detail)).stars, 3);
  assert.deepEqual(batches.filter(e => e.action === 'onboarding_bubble_delivery').map(e => JSON.parse(String(e.detail)).screen), screens);
});

test('V2 拒绝伪造的埋点字段', () => {
  for (const bad of [{ outcome: 'raw-name' }, { stars: 4 }, { screen: 'private' }, { blockReason: '/我是 清霜' }]) {
    assert.throws(() => parseOnboarding({ ...initial, ...bad }), /字段不完整/);
  }
});

test('V2 旧按钮、战败、部分签到、拒绝和恢复都保留真实操作状态', async t => {
  const { lessonResult } = await import('../../src/response/onboarding/telemetry');
  const { app } = await gameFixture(t, () => ({}), 200, { analytics_api_url: 'https://analytics.invalid', analytics_api_key: 'offline-key' });
  const batches = captureTeachingEvents(t);
  const event = Object.assign(app.events.groupMessage({ text: '/继续引导', platform: 'qq-bot' }), { BotId: '100017' });
  await app.invoke(event, async () => {
    for (const [command, outcome] of [['签到','partial'],['主线挑战 1-1','pending'],['普攻','defeat'],['自动','success'],['领取宝箱 1','stale'],['突破','refused'],['我的境界','unlisted']] as const) {
      lessonResult(1, command, { ...initial, outcome }, 1);
    }
    lessonResult(1, '退出引导', { ...initial, status: 'exited' });
    lessonResult(1, '继续引导', initial);
    lessonResult(1, '我是 清霜');
    lessonResult(1, '主线扫荡 1-1 5 非法参数');
  });
  t.mock.timers.tick(8000);
  await new Promise<void>(resolve => setImmediate(resolve));
  const ops = batches.filter(e => e.action === 'onboarding_operation');
  assert.deepEqual(ops.map(e => JSON.parse(String(e.detail)).outcome), ['partial','pending','defeat','success','stale','refused','unlisted','success','success']);
  assert.deepEqual(ops.map(e=>e.result), ['fail','success','fail','success','fail','fail','fail','success','success']);
  assert.doesNotMatch(JSON.stringify(batches), /清霜|非法参数/);
});

for (const [label, command, text] of [
  ['引气入体', '/引气入体', '当前境界：凡人'],
  ['重试', '/我', '暂时无法核对修行进度']
]) {
  test(`异常凡人查看主页只显示「${label}」并自动发送 ${command}`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, initial));
    const event = app.events.groupMessage({ text: '/我', platform: 'qq-bot' });
    const result = await app.invoke(event, () =>
      resGuide(event as GameEvent, {
        reason: 'GUIDE',
        replies: [{ title: '仙途初启', heading: '', text, buttons: [{ label, command }], advice: [] }]
      } as never)
    );
    assert.equal(requests.length, 0);
    assert.equal(result.messages.length, 1);
    assert.ok(result.messages[0].text.includes(text));
    const buttons = result.messages[0].nodes.flatMap(node =>
      node.type === 'ButtonGroup' || node.type === 'BT.group' ? node.value.flatMap(row => row.value) : []
    );
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].options?.data, command);
    assert.equal(buttons[0].options?.autoEnter, true);
    assert.ok(JSON.stringify(buttons).includes(label));
  });
}

test('V3 暂离接续后五步直达首突，明细只读，逐屏核对实际按钮和送达', async t => {
  const commands = ['/签到','/主线挑战 1-1','/领取宝箱 1','/主线扫荡 1-1 7','/突破'];
  const screens = ['checkin','chapter','explore_1','farm','realm','breakthrough_done'];
  const view = (i: number): OnboardingView => ({
    ...initial, status:'soft', phase: i === 5 ? 'rest' : screens[i].split('_')[0], screen:screens[i],
    version:i+10, outcome:i ? 'success' : undefined, title:screens[i],
    checkinAtMs:i ? 1700000000000 : undefined,
    firstBattleResult:i===2, stars:i===2?3:undefined,
    pendingChoice:i===3?'claim':undefined,
    decisionFrom:i===4?'claim':undefined,
    sinceCheckinMs:i===5?95000:undefined,
    summary:[1,2,5].includes(i) ? ['结算摘要'] : undefined, feedback:['完整明细'],
    actions:[{label:'操作',command:commands[i] ?? '/闭关'}]
  });
  assert.throws(()=>parseOnboarding({...view(1),summary:[{}]}));
  let index = 0;
  const {app,requests} = await gameFixture(t, r => businessEnvelope(r.bid,view(++index)),200,
    {analytics_api_url:'https://analytics.invalid',analytics_api_key:'offline-key'});
  await app.mount({ responseContent:onboardingContent });
  const batches = captureTeachingEvents(t);
  const event = (text: string) => Object.assign(app.events.groupMessage({text,platform:'qq-bot'}),{BotId:'100017',uid:1});
  const start = event('/我');
  let message = (await app.invoke(start,()=>showOnboarding(start as GameEvent,view(0)))).messages[0];
  for (const command of commands) {
    const buttons = message.nodes.flatMap(node => node.type === 'ButtonGroup' || node.type === 'BT.group' ? node.value.flatMap(row => row.value) : []);
    assert.equal(buttons.find(b => b.options?.data === command)?.options?.autoEnter,true,command);
    message=(await app.dispatch(event(command))).messages[0];
    if ([1,2,5].includes(index)) {
      assert.match(message.text,/结算摘要/);
      assert.doesNotMatch(message.text,/完整明细/);
      assert.match(JSON.stringify(message.nodes),/教学详情/);
      const count=requests.length;
      message=(await app.dispatch(event('/教学详情'))).messages[0];
      assert.match(message.text,/完整明细/);
      assert.equal(requests.length,count);
    }
  }
  assert.deepEqual(requests.map(r=>r.body.arguments),commands.map((command,i)=>({version:i+10,command})));
  t.mock.timers.tick(8000);
  await new Promise<void>(resolve=>setImmediate(resolve));
  const details=(name:string)=>batches.filter(e=>e.action===name).map(e=>JSON.parse(String(e.detail)));
  const renders=details('onboarding_button_render');
  assert.equal(renders.length,9);
  assert.ok(renders.every(row=>row.flow===3 && row.revision==='3.4' && row.renderedActions===row.expectedActions && row.rendered>=2));
  assert.equal(renders[1].renderedActions,1);
  assert.deepEqual(details('onboarding_first_battle_offer').map(d=>d.available),[['challenge_1']]);
  assert.deepEqual(details('onboarding_first_battle_choice').map(d=>d.step),['challenge_1']);
  assert.equal(details('onboarding_bubble_delivery').filter(d=>d.source==='detail').length,3);
  assert.deepEqual(details('onboarding_first_battle_result').map(d=>[d.outcome,d.stars]),[['success',3]]);
  assert.deepEqual(details('onboarding_chest_offer').map(d=>[d.claimRendered,d.delivered]),[[true,true]]);
  assert.deepEqual(details('onboarding_chest_choice').map(d=>d.step),['detail','claim']);
  assert.deepEqual(details('onboarding_growth_ready').map(d=>d.delivered),[true]);
  assert.deepEqual(details('onboarding_breakthrough_choice').map(d=>d.step),['breakthrough']);
  assert.equal(details('onboarding_claim_offer').length,1);
  assert.deepEqual(details('onboarding_claim_choice').map(d=>d.step),['sweep']);
  assert.deepEqual(details('onboarding_funnel_completed').map(d=>[d.checkinAtMs,d.sinceCheckinMs]),[[1700000000000,95000]]);
  assert.ok(details('onboarding_operation').every(d=>d.checkinAtMs===1700000000000));
  assert.deepEqual(renders.map(r=>r.receiptId),details('onboarding_bubble_delivery').map(r=>r.receiptId));
  assert.deepEqual(details('onboarding_button_action').map(d=>d.screen),screens.slice(0,-1));
  assert.deepEqual(details('onboarding_breakthrough').map(d=>d.sinceCheckinMs),[95000]);
  assert.deepEqual(details('onboarding_button_action').map(d=>d.receiptId),[0,2,4,5,6].map(i=>renders[i].receiptId));
  assert.equal(details('onboarding_detail').length,3);
  assert.doesNotMatch(JSON.stringify(batches),/完整明细|结算摘要|宋玉/);
});

test('V3.1 元婴道途每页都呈现实际状态、回看、暂离和当页分支', async t => {
  const menu:OnboardingView={...initial,phase:'milestone.soul-path', version:12,
    actions:[{label:'查看实际状态 · /元婴道途',command:'/元婴道途'}],
    entries:[{label:'回看已开放功能',command:'/继续引导 12 history'}],
    branchMenu:{lines:['首次查看效果'],items:Array.from({length:12},(_,i)=>({id:'feature-'+i,name:'分支'+i,description:'说明',command:'/继续引导 12 feature-'+i,learned:false}))}};
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,menu),200,{analytics_api_url:'https://analytics.invalid',analytics_api_key:'offline-key'});
  await app.mount({responseContent:onboardingContent});
  const batches=captureTeachingEvents(t);
  const event=(text:string)=>Object.assign(app.events.groupMessage({text,platform:'qq-bot'}),{BotId:'100017',uid:1});
  const start=event('/继续引导');
  let opened=await app.invoke(start,()=>showOnboarding(start as GameEvent,menu));
  for (let page=1;page<=3;page++){
    const nodes=JSON.stringify(opened.messages[0].nodes);
    for (const cmd of ['/元婴道途','/退出引导','/继续引导 12 history',...menu.branchMenu!.items.slice((page-1)*5,page*5).map(i=>i.command)]) assert.ok(nodes.includes(cmd),cmd);
    if(page===3)break;
    const next=nodes.match(new RegExp('/引导目录分页 [a-f0-9]{12} '+(page+1)))?.[0];
    assert.ok(next);
    const e=event(next);
    await app.dispatch(e);
    opened=await app.invoke(e,()=>handleOnboardingResponse(e as GameEvent,()=>assert.fail()));
  }
  assert.equal(requests.length,0);
  t.mock.timers.tick(8000);
  await new Promise<void>(resolve=>setImmediate(resolve));
  const renders=batches.filter(e=>e.action==='onboarding_button_render').map(e=>JSON.parse(String(e.detail)));
  assert.deepEqual(renders.map(r=>[r.expectedActions,r.renderedActions,r.expectedEntries,r.renderedEntries]),[[1,1,6,6],[1,1,6,6],[1,1,3,3]]);
});

test('V3.1 恢复后选择推图，记录原气泡与路线，下一屏刷新扫荡次数',async t=>{
  const view:OnboardingView={...initial,status:'soft',phase:'farm',screen:'farm',resumeFrom:'active',version:5,actions:[{label:'扫荡',command:'/主线扫荡 1-1 7'},{label:'继续挑战 1-2',command:'/主线挑战 1-2'}]};
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,{...view,version:6,resumeFrom:undefined,outcome:'success',actions:[{label:'扫荡',command:'/主线扫荡 1-1 6'}]}),200,{analytics_api_url:'https://analytics.invalid',analytics_api_key:'offline-key'});
  await app.mount({responseContent:onboardingContent});
  const batches=captureTeachingEvents(t);
  const event=(text:string)=>Object.assign(app.events.groupMessage({text,platform:'qq-bot'}),{BotId:'100017',uid:1});
  const start=event('/主页');
  const msg=(await app.invoke(start,()=>showOnboarding(start as GameEvent,view))).messages[0];
  const buttons=msg.nodes.flatMap(n=>n.type==='ButtonGroup'||n.type==='BT.group'?n.value.flatMap(row=>row.value):[]);
  assert.equal(buttons.find(b=>b.options?.data==='/主线挑战 1-2')?.options?.autoEnter,true);
  assert.match(JSON.stringify((await app.dispatch(event('/主线挑战 1-2'))).messages[0].nodes),/主线扫荡 1-1 6/);
  assert.equal(requests.length,1);
  t.mock.timers.tick(8000);
  await new Promise<void>(resolve=>setImmediate(resolve));
  const detail=(name:string)=>JSON.parse(String(batches.find(e=>e.action===name)?.detail));
  assert.equal(detail('onboarding_resume_action').resumeFrom,'active');
  assert.equal(detail('onboarding_resume_action').step,'challenge_2');
  assert.equal(detail('onboarding_route_choice').receiptId,detail('onboarding_button_render').receiptId);
});

test('V3.1 普通玩法回执按玩家核对和去重，不混入教学点击',async t=>{
  const {trackTeachingReceipt}=await import('../../src/analytics');
  const {app}=await gameFixture(t,()=>assert.fail(),200,{analytics_api_url:'https://analytics.invalid',analytics_api_key:'offline-key'});
  const batches=captureTeachingEvents(t);
  const e=Object.assign(app.events.groupMessage({text:'/签到',platform:'qq-bot'}),{BotId:'100017',uid:1});
  await app.invoke(e,async()=>{
    const receipt={name:'onboarding_external_step',playerId:1,phase:'checkin',version:2,timestamp:new Date().toISOString()};
    trackTeachingReceipt({onboardingEvents:[receipt,receipt,{...receipt,playerId:2}]},1);
  });
  t.mock.timers.tick(8000);
  await new Promise<void>(resolve=>setImmediate(resolve));
  assert.deepEqual(batches.filter(e=>e.action==='onboarding_external_step').map(e=>[e.uid,e.category]),[[1,'教学/checkin']]);
});

test('V3.2 道途追加提醒按角色和版本去重，主动查看不受限，失败可重试',async t=>{
  const { app }=await gameFixture(t,()=>assert.fail(),200,{analytics_api_url:'https://analytics.invalid',analytics_api_key:'offline-key'});
  await app.mount({responseContent:onboardingContent});
  const batches=captureTeachingEvents(t);
  const menu:OnboardingView={...initial,phase:'milestone.soul-path',version:43,
    actions:[{label:'查看实际状态 · /元婴道途',command:'/元婴道途'}],
    entries:[{label:'回看已开放功能',command:'/继续引导 43 history'}],
    branchMenu:{lines:['首次查看说明'],items:['元婴道途','元婴神魂','道途印证'].map((name,i)=>({id:'soul-'+i,name,description:'说明',command:'/继续引导 43 soul-'+i,learned:false}))}};
  const event=(uid:number)=>Object.assign(app.events.groupMessage({text:'/主线扫荡 1-1 1',platform:'qq-bot',userId:String(uid)}),{BotId:'100017',uid});
  let fail=false;
  app.actions.on('message.send',()=>[fail?createResult(ResultCode.Fail,'error',null):createResult(ResultCode.Ok,'sent',{id:'ok'})]);
  const send=async(uid:number,version:number)=>{
    const e=event(uid);
    const run=await app.invoke(e,async()=>{
      const receipt=Format.createMarkdown().addText('实际结算回执');
      if(!await sendOnboardingFollowup(e as GameEvent,{onboarding:{...menu,version}},'主线扫荡',receipt)){
        const [message]=useMessage();
        await message.send({format:Format.create().addText('实际结算回执')});
      }
    });
    assert.ok(run.messages[0].text.includes('实际结算回执'));
    if(!fail) assert.equal(run.actions[run.messages[0].actionIndex].results?.[0].code,ResultCode.Ok);
    return JSON.stringify(run.messages[0].nodes).includes('/元婴道途');
  };
  assert.equal(await send(21,43),true);
  assert.equal(await send(21,43),false);
  const e=event(21);
  const direct=await app.invoke(e,()=>showOnboarding(e as GameEvent,menu));
  assert.match(JSON.stringify(direct.messages[0].nodes),/元婴道途/);
  assert.equal(await send(22,43),true);
  assert.equal(await send(21,44),true);
  fail=true;
  await send(23,43);
  fail=false;
  assert.equal(await send(23,43),true);
  t.mock.timers.tick(8000);
  await new Promise<void>(resolve=>setImmediate(resolve));
  assert.equal(batches.filter(x=>x.action==='onboarding_reminder_suppressed').length,1);
  assert.deepEqual(batches.filter(x=>x.action==='onboarding_reminder_shown').map(x=>x.category),
    ['教学/followup','教学/direct','教学/followup','教学/followup','教学/followup']);
  const detail=JSON.parse(String(batches.find(x=>x.action==='onboarding_button_render')?.detail));
  assert.equal(detail.source,'followup');
  assert.match(detail.pluginVersion,/^\d+\.\d+\.\d+/);
  assert.deepEqual(detail.missingKinds,[]);
  const {teachingButtons}=await import('../../src/response/onboarding/telemetry');
  const missing=teachingButtons([],menu);
  assert.deepEqual(missing.missingKinds,['soul_path','branch']);
  assert.equal(missing.renderedActions,0);
  assert.deepEqual(missing.missingActionSlots,[0]);
  assert.deepEqual(missing.missingEntrySlots,[0,1,2,3]);
});

test('V3.3 领箱后继续推图，连败后扫荡，按实际回执区分首次选择、重试与突破', async t => {
  const push = { label: '再次挑战 1-4', command: '/主线挑战 1-4' };
  const sweep = { label: '快速修炼 · 扫荡 5 次', command: '/主线扫荡 1-1 5' };
  const farm: OnboardingView = {
    ...initial, phase: 'farm', screen: 'farm', pendingChoice: 'claim', checkinAtMs: 1700000000000,
    title: '宝箱已领取', lines: ['还差 125 修为'], actions: [sweep, push]
  };
  for (const invalid of [{battleStage:'任意文本'}, {lossStreak:-1}, {decisionFrom:'x'}, {pendingChoice:{}}, {checkinAtMs:0}]) {
    assert.throws(() => parseOnboarding({...farm,...invalid}));
  }
  const loss: OnboardingView = {
    ...farm, title: '挑战未胜 · 先突破再战', summary: ['本次未获得通关修为'], feedback: ['战报明细'],
    version: 2, outcome: 'defeat', pendingChoice: 'defeat', decisionFrom: 'claim', battleStage: '1-4', lossStreak: 1
  };
  const replies: OnboardingView[] = [
    loss,
    {...loss, version:3, decisionFrom:'defeat', lossStreak:2},
    {...initial, version:4, phase:'realm', screen:'realm', outcome:'success', decisionFrom:'defeat', actions:[{label:'突破',command:'/突破'}]}
  ];
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,replies.shift()),200,
    {analytics_api_url:'https://analytics.invalid',analytics_api_key:'offline-key'});
  await app.mount({responseContent:onboardingContent});
  const batches=captureTeachingEvents(t);
  const event=(text:string)=>Object.assign(app.events.groupMessage({text,platform:'qq-bot'}),{BotId:'100017',uid:1});
  const start=event('/我');
  await app.invoke(start,()=>showOnboarding(start as GameEvent,farm));
  for (let index=0;index<2;index++) {
    const msg=(await app.dispatch(event(push.command))).messages[0];
    assert.match(msg.text,/未获得通关修为/);
    assert.doesNotMatch(msg.text,/战报明细/);
    const buttons=msg.nodes.flatMap(n=>n.type==='ButtonGroup'||n.type==='BT.group'?n.value.flatMap(row=>row.value):[]);
    assert.deepEqual(buttons.slice(0,2).map(b=>[b.options?.data,b.options?.autoEnter]),[[sweep.command,true],[push.command,true]]);
    assert.match(JSON.stringify(msg.nodes),/查看战报/);
  }
  await app.dispatch(event(sweep.command));
  assert.equal(requests.length,3);
  t.mock.timers.tick(8000);
  await new Promise<void>(resolve=>setImmediate(resolve));
  const details=(name:string)=>batches.filter(e=>e.action===name).map(e=>JSON.parse(String(e.detail)));
  assert.deepEqual(details('onboarding_claim_choice').map(d=>d.step),['challenge_4']);
  assert.deepEqual(details('onboarding_defeat_offer').map(d=>d.growth),['sweep','sweep']);
  assert.deepEqual(details('onboarding_retry_count').map(d=>d.retries),[0,1]);
  assert.deepEqual(details('onboarding_defeat_choice').map(d=>d.step),['challenge_4','sweep']);
  assert.deepEqual(details('onboarding_defeat_choice').map(d=>d.receiptId),details('onboarding_defeat_offer').map(d=>d.receiptId));
  assert.equal(details('onboarding_funnel_completed').length,0);
});

test('V3.3 战败时按服务端可用入口记录无报价和直接突破，查看战报不重复计入推荐', async t => {
  const { app, requests } = await gameFixture(t, () => assert.fail(), 200,
    { analytics_api_url: 'https://analytics.invalid', analytics_api_key: 'offline-key' });
  await app.mount({ responseContent: onboardingContent });
  const batches = captureTeachingEvents(t);
  const event = (text: string) => Object.assign(app.events.groupMessage({ text, platform: 'qq-bot' }), { BotId: '100017', uid: 1 });
  const loss: OnboardingView = {
    ...initial, phase: 'farm', screen: 'farm', pendingChoice: 'defeat', lossStreak: 2, battleStage: '1-4',
    blockReason: 'insufficient_energy', actions: [{ label: '再次挑战 1-4', command: '/主线挑战 1-4' }]
  };
  const home = event('/我');
  const limited = await app.invoke(home, () => showOnboarding(home as GameEvent, { ...loss, resumeFrom: 'active' }));
  assert.doesNotMatch(JSON.stringify(limited.messages[0].nodes), /主线扫荡|快速修炼/);
  const next = event('/继续引导');
  const ready = await app.invoke(next, () => showOnboarding(next as GameEvent, {
    ...loss, phase: 'realm', screen: 'realm', blockReason: undefined, feedback: ['战报'], summary: ['已可突破'],
    actions: [{ label: '突破至炼气二层', command: '/突破' }]
  }));
  assert.match(JSON.stringify(ready.messages[0].nodes), /突破至炼气二层/);
  await app.dispatch(event('/教学详情'));
  t.mock.timers.tick(8000);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(requests.length, 0);
  assert.deepEqual(batches.filter(e => e.action === 'onboarding_defeat_offer').map(e => e.category), ['教学/none', '教学/breakthrough']);
  assert.deepEqual(batches.filter(e => e.action === 'onboarding_resume_reason').map(e=>e.category), ['教学/natural']);
  assert.equal(batches.filter(e => e.action === 'onboarding_retry_count' || e.action === 'onboarding_defeat_choice').length, 0);
});

test('V3.4 首战只计结算，区分缺键、发送失败、跨日暂离和过期选择', async t => {
  const { lessonResult, lessonOffer, teachingButtons, lessonMenuChoice } = await import('../../src/response/onboarding/telemetry');
  const { app } = await gameFixture(t, () => ({}), 200, { analytics_api_url: 'https://analytics.invalid', analytics_api_key: 'offline-key' });
  const batches = captureTeachingEvents(t);
  const event = Object.assign(app.events.groupMessage({ text: '/我', platform: 'qq-bot' }), { BotId: '100017' });
  const view: OnboardingView = { ...initial, phase: 'explore', screen: 'explore_1', checkinAtMs: Date.now()-86400000,
    actions: [{command:'/领取宝箱 1', label:'领取50灵晶'}, {command:'/主线挑战 1-2',label:'继续挑战 1-2'}] };
  assert.throws(()=>parseOnboarding({...view,firstBattleResult:'true'}));
  await app.invoke(event, async () => {
    lessonResult(1, '主线挑战 1-1', {...initial, outcome:'pending'}, 1);
    lessonResult(1, '自动', {...initial, outcome:'defeat', firstBattleResult:true}, 2);
    lessonOffer(1, {...view,resumeFrom:'exited',recoveredFirstBattle:'success', stars:3}, {}, true, teachingButtons([],view));
    lessonOffer(1, view, {}, false, teachingButtons(view.actions.map(a=>({type:'Button',options:{data:a.command}})),view));
    lessonResult(1, '领取宝箱 1', {...initial,outcome:'stale'}, 3, {view});
    lessonResult(1, '主线挑战 1-2', {...initial,outcome:'pending'}, 3, {view});
    lessonMenuChoice(1, {view}, 'exit', 'requested');
    lessonMenuChoice(1, {view:{...view,actions:[{command:'/突破',label:'突破'}]}}, 'exit', 'requested');
  });
  t.mock.timers.tick(8000);
  await new Promise<void>(resolve=>setImmediate(resolve));
  const details=(name:string)=>batches.filter(e=>e.action===name).map(e=>JSON.parse(String(e.detail)));
  assert.deepEqual(details('onboarding_first_battle_result').map(d=>[d.outcome,!!d.recovered]),[['defeat',false],['success',true]]);
  assert.deepEqual(details('onboarding_chest_offer').map(d=>[d.claimOffered,d.claimRendered,d.delivered]),[[true,false,true],[true,true,false]]);
  assert.deepEqual(details('onboarding_resume_reason').map(d=>[d.reason,d.crossDaySinceCheckin]),[['explicit_exit',true]]);
  assert.deepEqual(details('onboarding_chest_choice').map(d=>d.step),['challenge_2','exit']);
  assert.deepEqual(details('onboarding_breakthrough_choice').map(d=>d.step),['exit']);
});
