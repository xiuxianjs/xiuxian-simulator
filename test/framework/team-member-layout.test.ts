import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createResult, ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());

test('队伍成员处理回执按真实业务状态展示，未确认结果提供查询入口', async t => {
  let raw: unknown;
  let refusal: string | undefined;
  const { app, requests } = await gameFixture(t, request => refusal === undefined ? businessEnvelope(request.bid, raw) : businessEnvelope(request.bid, undefined, [{ title: '', heading: '', text: refusal, buttons: [], advice: [] }]));
  app.actions.on('mention.get', () => [createResult(ResultCode.Ok, 'Target mention', [{ UserId: 'private-platform-id', IsBot: false }])]);
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const pairs = [
    ['/转让队长 12', { outcome: 'transferred' }, ['队长已成功转让', '道友 #12', '你成为普通队员']],
    ['/队伍踢出 12', { kicked: true }, ['已将该玩家踢出队伍', '道友 #12', '其余成员继续留队']],
    ['/队伍位置设置 12 3', { outcome: 'updated' }, ['位置设置成功', '道友 #12', '出战位置：3 号位', '双方出战位置已互换']],
    ['/设置队伍境界门槛 筑基初期', { outcome: 'updated', realmId: 8 }, ['队伍境界门槛已设置', '境界门槛：筑基初期', '当前成员继续留队']],
    ['/转让队长 @目标', { outcome: 'transferred' }, ['本次 @ 的道友']]
  ] as const;
  for (const [command, valid, texts] of pairs) for (const data of [valid, {}]) {
    raw = data;
    const result = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
    assert.ok(view.commands.includes('/我的队伍'));
    assert.doesNotMatch(view.text, /private-platform-id/);
    if (data === valid) for (const text of texts) assert.ok(view.text.includes(text), view.text);
    else { assert.match(view.text, /结果待核对/); assert.doesNotMatch(view.text, /成功|已将该玩家踢出|门槛已设置/); }
  }
  for (const [command, data, reason, expected] of [
    ['/转让队长 12', { outcome: 'not_leader' }, undefined, '你不是队长'],
    ['/转让队长 12', { outcome: 'self' }, undefined, '不能转让给自己'],
    ['/队伍位置设置 12 3', { outcome: 'same_position' }, undefined, '无需调整'],
    ['/队伍位置设置 12 4', { outcome: 'updated' }, undefined, '结果待核对'],
    ['/队伍位置设置 12 2', { outcome: 'not_leader' }, undefined, '你不是队长'],
    ['/队伍位置设置 12 2', undefined, '当前队伍 4 人，上限 3 人，还需减少 1 人。可返回队伍调整后再参加。', '还需减少 1 人'],
    ['/队伍踢出 12', undefined, '当前队长身份已失效，请刷新队伍信息', '当前队长身份已失效'],
    ['/设置队伍境界门槛 无', { outcome: 'cancel_noop', realmId: null }, undefined, '门槛取消未生效'],
    ['/设置队伍境界门槛 取消', { outcome: 'updated', realmId: 8 }, undefined, '结果待核对'],
    ['/设置队伍境界门槛 内部诊断占位词', { outcome: 'realm_not_found', realmId: null }, undefined, '境界不存在'],
    ['/队伍踢出 12', undefined, '内部诊断占位词', '结果待核对']
  ] as const) {
    raw = data; refusal = reason;
    const result = await app.dispatch(app.events.groupMessage({ text: command, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(view.text.includes(expected), view.text);
    assert.doesNotMatch(view.text, /内部诊断占位词|成功|已取消队伍境界门槛/);
    assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
    assert.ok(view.commands.includes('/我的队伍'));
    assert.ok(!view.commands.includes(command));
  }
  assert.equal(requests.length, 21);
});

test('站位选择和候选队员使用有效编号，门槛输入和空列表均可返回', async t => {
  let raw: unknown = { targetSuggestions: [8, 12] };
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, raw));
  app.actions.on('mention.get', () => [createResult(ResultCode.Ok, 'No mentions', [])]);
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const [command, texts, commands] of [
    ['/队伍位置设置', ['请选择目标出战位置', '仅队长'], ['/队伍位置设置 1', '/队伍位置设置 2', '/队伍位置设置 3']],
    ['/队伍位置设置 4', ['出战位置为1至3'], ['/队伍位置设置']],
    ['/设置队伍境界门槛', ['请输入完整境界名称', '仅队长'], ['/设置队伍境界门槛 ', '/天书']],
    ['/转让队长', ['当前队员', '队员 #8', '目标接任队长'], ['/转让队长 8', '/转让队长 12']],
    ['/队伍踢出', ['当前队员', '目标退出队伍'], ['/队伍踢出 8']],
    ['/队伍位置设置 3', ['目标位置：3 号位', '队员 #8'], ['/队伍位置设置 8 3']]
  ] as const) {
    const result = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1, command);
    const view = inspectMessage(result.messages[0].nodes);
    for (const text of texts) assert.ok(view.text.includes(text), view.text);
    for (const cmd of commands) assert.ok(view.commands.includes(cmd), cmd);
    assert.ok(!view.commands.some(cmd => /^\/队伍位置设置 [456]$/.test(cmd)));
    assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
    assert.ok(view.commands.includes('/我的队伍'));
  }
  raw = { targetSuggestions: [] };
  const empty = await app.dispatch(app.events.privateMessage({ text: '/转让队长', platform: 'qq-bot' }));
  assert.match(empty.messages[0].text, /暂无可选队员/);
  assert.ok(empty.messages[0].commands.includes('/我的队伍'));
  assert.equal(requests.length, 4);
});
