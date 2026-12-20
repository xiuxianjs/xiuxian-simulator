import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger, onResponse, useMessage } from 'alemonjs';
import { inspectMessage, createTestApp } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { notificationNoticeData } from '../../src/notification/presentation';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());

test('发起、状态、取消匹配按服务端时间和状态展示，不凭空宣布匹配结果', async t => {
  let data: unknown;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    ['/匹配主线 7-3', { targetLabel: '主线 7-3', waitedSeconds: 2, timeoutSeconds: 180, strategy: '等待同目标修士进入匹配池' }, ['已进入匹配','已等待：2秒','时限：180秒','等待同目标修士进入匹配池'], true],
    ['/匹配秘境 5', { targetLabel: '秘境 灵溪' }, ['已进入匹配','秘境 灵溪'], true],
    ['/匹配状态', { targetLabel: '秘境 灵溪', waitedSeconds: 95, timeoutSeconds: 180, phase: 'ADJACENT_REALM' }, ['状态：匹配中','已等待：95秒','优先同大境界，其次相邻大境界'], true],
    ['/匹配状态', { targetLabel: '秘境 灵溪', waitedSeconds: 180, timeoutSeconds: 180, phase: 'NEAREST_REALM' }, ['已达到提示时限','结果待核对'], true],
    ['/匹配状态', null, ['当前未查到有效匹配记录','结果待核对'], false],
    ['/匹配状态', { targetLabel: '秘境 灵溪', waitedSeconds: 0, timeoutSeconds: 0, phase: 'WAITING' }, ['加载失败'], false],
    ['/取消匹配', { cancelled: true, targetLabel: '主线 7-3' }, ['取消成功','已取消匹配：主线 7-3','不会解散已经形成的队伍'], false],
    ['/取消匹配', { cancelled: false, targetLabel: null }, ['本次未取消有效匹配记录','结果待核对'], false],
    ['/取消匹配', {}, ['结果待核对'], false],
    ['/匹配秘境 5', { targetLabel: '秘境 灵溪', waitedSeconds: -1 }, ['结果待核对'], false]
  ] as const;
  for (const [command, raw, texts, cancellable] of cases) for (const isPrivate of [true, false]) {
    data = raw;
    const event = isPrivate ? app.events.privateMessage({ text: command, platform: 'qq-bot' }) : app.events.groupMessage({ text: command, platform: 'qq-bot' });
    const result = await app.dispatch(event);
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    for (const text of texts) assert.ok(view.text.includes(text), view.text);
    assert.doesNotMatch(view.text, /状态：匹配成功|状态：匹配超时|已加入队伍/);
    assert.equal(view.commands.includes('/取消匹配'), cancellable);
    for (const button of ['/匹配状态','/我的通知','/我的队伍']) assert.ok(view.commands.includes(button), button);
    assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
    if (command === '/匹配秘境 5' && raw && 'targetLabel' in raw && !('waitedSeconds' in raw)) assert.doesNotMatch(view.text, /已等待：|时限：|当前策略：/);
  }
  assert.equal(requests.length, cases.length * 2);
});

test('后台匹配通知提供成功或超时对应入口，历史仍使用原事件编号确认送达', async t => {
  const success = '匹配成功\n已加入队伍：19\n目标：主线 7-3\n请使用 /我的队伍 查看详情';
  const timeout = '匹配超时\n3分钟内未匹配到合适队伍\n目标：秘境 灵溪\n请重新尝试匹配';
  const cancelled = '匹配已取消\n目标：秘境 灵溪\n目标已失效';
  const rows = [{ id:'team.match:1:5:101:success', text:success, state:'匹配成功' }, { id:'team.match:1:5:102:timeout', text:timeout, state:'匹配超时' }, { id:'team.match:1:5:103:target-unavailable', text:cancelled, state:'匹配已取消' }];
  const direct = createTestApp();
  t.after(() => direct.dispose());
  for (const row of rows) {
    const handler = onResponse(['private.message.create'], async () => { const [message] = useMessage(); await message.send({format: notificationNoticeData([{type:'Text',value:row.text}], 'team.match')}); });
    const result = await direct.runHandler(handler,direct.events.privateMessage({platform:'qq-bot'}));
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, new RegExp(`状态：${row.state}`));
    assert.ok(view.commands.includes('/我的队伍'));
    assert.ok(!view.commands.some(command => /^\/(匹配主线|匹配秘境|取消匹配)(?:\s|$)/.test(command)));
    if (row.state === '匹配超时') for (const command of ['/查看主线','/查看秘境']) assert.ok(view.commands.includes(command));
  }
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, request.path.endsWith('history-delivered') ? {} : { page:1,hasNext:false,items:rows.map(row=>({id:row.id,text:row.text,time:'2026-12-18T08:30:00Z',delivery:'delivered'})) }));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const result = await app.dispatch(app.events.privateMessage({text:'/我的通知',platform:'qq-bot'}));
  assert.deepEqual(result.errors, []);
  const view = inspectMessage(result.messages[0].nodes);
  for (const row of rows) assert.ok(view.text.includes(`状态：${row.state}`));
  assert.ok(view.text.includes('已加入队伍：19'));
  assert.ok(view.commands.includes('/我的队伍'));
  assert.ok(view.commands.includes('/匹配状态'));
  assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
  assert.deepEqual(requests.at(-1)?.body.arguments, {eventIds:rows.map(row=>row.id)});
});
