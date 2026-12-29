import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { parseMyTeamApplicationPage, parseTeamApplicationPage } from '../../src/api/bot/team-application-page';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

const createdAt = '2026-12-18T08:30:00Z';
const application = { id: 101, userId: 12, userName: '青禾', teamId: 19, status: 0, createdAt };
const sent = { ...application, leaderName: '青云' };
const invitation = { id: 301, teamId: 19, leaderName: '青云', inviterName: '白露', createdAt };
const access = { ok: true, realmName: '筑基初期' };
const records = { isLeader: false, realmName: '筑基初期', canUseSecondLayerFeature: true, applications: [sent] };
const pending = { teamId: 19, leaderName: '青云', applications: [application] };

after(() => shutdownLogger());

test('队伍申请与邀请列表按记录编号处理，分页、角色和常驻导航保持正确', async t => {
  let mode = 'leader';
  const { app, requests } = await gameFixture(t, request => {
    const op = request.path.split('/').at(-1);
    if (mode === 'error') return businessEnvelope(request.bid, { malformed: true });
    if (op === 'teams.applications') return businessEnvelope(request.bid, mode === 'denied' ? { error: '你不是队长' } : { ...pending, applications: mode === 'empty' ? [] : Array.from({ length: 5 }, (_, i) => ({ ...application, id: 101 + i, userId: 12 + i })) });
    if (op === 'teams.my-applications') return businessEnvelope(request.bid, { records: { ...records, isLeader: mode === 'leader', applications: mode === 'empty' ? [] : [sent] }, pending: mode === 'leader' ? pending : null });
    return businessEnvelope(request.bid, { access, invitations: mode === 'empty' ? [] : [invitation] });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    ['leader', '/处理队伍申请 2', ['青禾 #14', '申请编号：103', '队伍编号：19'], ['/队伍同意 103', '/队伍拒绝 103', '/查看信息 14', '/队伍申请 1', '/队伍申请 3']],
    ['leader', '/我的队伍申请', ['青禾 #12', '待队长审核', '申请时间：2026-12-18 16:30:00'], ['/队伍同意 101', '/队伍拒绝 101']],
    ['member', '/我的队伍申请', ['青云的队伍 #19', '申请编号：101'], ['/队伍信息 19', '/取消队伍申请 101']],
    ['member', '/我的队伍邀请', ['青云的队伍 #19', '邀请人：白露', '邀请编号：301', '待本人处理'], ['/队伍信息 19', '/队伍邀请同意 301', '/队伍邀请拒绝 301']],
    ['empty', '/队伍申请', ['暂无入队申请'], []], ['empty', '/我的队伍申请', ['暂无待审核'], []], ['empty', '/我的队伍邀请', ['暂无待处理'], []],
    ['denied', '/队伍申请', ['你不是队长'], []], ['error', '/队伍申请 2', ['加载失败'], ['/队伍申请 2']], ['error', '/我的队伍申请', ['加载失败'], ['/我的队伍申请 1']], ['error', '/我的队伍邀请', ['加载失败'], ['/我的队伍邀请 1']]
  ] as const;
  for (const [state, command, texts, commands] of cases) {
    mode = state;
    const result = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1, command);
    const view = inspectMessage(result.messages[0].nodes);
    for (const text of texts) assert.ok(view.text.includes(text), `${command}: ${view.text}`);
    for (const cmd of commands) assert.ok(view.commands.includes(cmd), `${command}: ${cmd}`);
    assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
    assert.ok(view.commands.includes('/我的队伍'));
    if (['empty', 'error', 'denied'].includes(state)) assert.ok(!view.commands.some(cmd => /\/(队伍同意|队伍拒绝|取消队伍申请|队伍邀请同意|队伍邀请拒绝) \d/.test(cmd)));
    if (state === 'member') assert.ok(!view.commands.some(cmd => /^\/队伍(?:同意|拒绝) /.test(cmd)));
  }
  assert.equal(requests.length, cases.length);
  assert.ok(requests.every(req => Object.keys(req.body.arguments as object).length === 0));
});

test('所有处理回执核对真实业务结果，异常不报告成功也不自动重试', async t => {
  let data: unknown;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    ['/队伍同意 101', { id: 19 }, '已同意', '/队伍申请'], ['/队伍拒绝 101', { rejected: true }, '已拒绝', '/队伍申请'],
    ['/队伍邀请同意 301', { id: 19 }, '已接受邀请', '/我的队伍邀请'], ['/队伍邀请拒绝 301', { rejected: true }, '已拒绝', '/我的队伍邀请'],
    ['/取消队伍邀请 301', { outcome: 'cancelled' }, '已取消邀请', '/我的队伍'], ['/取消队伍申请 101', { outcome: 'cancelled', leaderName: '青云' }, '取消成功', '/我的队伍申请'],
    ['/加入队伍 19', { id: 101, teamId: 19, status: 0 }, '入队申请已发送', '/我的队伍申请'], ['/加入队伍 19', { id: 101, teamId: 19, status: 1 }, '已成功加入队伍', '/我的队伍'],
    ['/邀请入队 12', { id: 301, status: 0 }, '邀请已发送', '/我的队伍']
  ] as const;
  for (const [command, valid, text, back] of cases) for (const response of [valid, {}]) {
    data = response;
    const result = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1, command);
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(view.text.includes(response === valid ? text : '结果待核对'), `${command}: ${view.text}`);
    assert.ok(view.commands.includes(back));
    assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
    if (response !== valid) assert.ok(!view.commands.some(cmd => /\/(?:队伍同意|队伍拒绝|取消队伍申请|取消队伍邀请|加入队伍|邀请入队|队伍邀请同意|队伍邀请拒绝) \d/.test(cmd)));
  }
  assert.equal(requests.length, cases.length * 2);
});

test('队伍申请分页与旧版全量结果的文字和指令一致', async t => {
  let payload: unknown;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, payload));

  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const mode of ['direct', 'leader', 'sent']) {
    const rows = Array.from({ length: 5 }, (_, i) => ({ ...sent, id: 101 + i, userId: 12 + i }));

    for (const page of [2, 99]) {
      const text = (mode === 'direct' ? '/队伍申请 ' : '/我的队伍申请 ') + page;
      const run = async (data: unknown) => {
        payload = data;
        const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));

        assert.deepEqual(result.errors, []);
        assert.equal(result.messages.length, 1);
        assert.equal(requests.at(-1)?.listPage, 'v1/' + page);
        assert.deepEqual(requests.at(-1)?.body.arguments, {});
        const view = inspectMessage(result.messages[0].nodes);

        assert.ok(view.commands.includes((mode === 'sent' ? '/取消队伍申请 ' : '/队伍同意 ') + (page === 2 ? 103 : 105)));

        return [view.text, view.commands];
      };
      const incoming = { ...pending, applications: rows };
      const legacy = mode === 'direct' ? incoming : { records: { ...records, isLeader: mode === 'leader', applications: rows }, pending: incoming };
      const visible = rows.slice(page === 2 ? 2 : 4, page === 2 ? 4 : 5);
      const compact = mode === 'sent'
        ? { total: 5, sent: visible.map(({ id, teamId, leaderName, createdAt }) => ({ id, teamId, leaderName, createdAt })) }
        : { total: 5, ...pending, applications: visible.map(({ id, userId, userName, createdAt }) => ({ id, userId, userName, createdAt })) };

      assert.deepEqual(await run(compact), await run(legacy));
    }
  }
  assert.equal(requests.length, 12);
});

test('队伍申请拒绝缺项、错误总数与无效目标，保留境界门槛', () => {
  assert.throws(() => parseTeamApplicationPage({ ...pending, total: 5 }, 2));
  assert.throws(() => parseTeamApplicationPage({ ...pending, total: -1 }, 1));
  assert.throws(() => parseMyTeamApplicationPage({ total: 1, sent: [{ ...sent, teamId: 0 }] }, 1));
  const { records: locked } = parseMyTeamApplicationPage({ lockedRealm: '炼气' }, 1);

  assert.equal(locked.canUseSecondLayerFeature, false);
  assert.equal(locked.realmName, '炼气');
});

test('我的队伍邀请按页接收，支持旧响应、越界和错误恢复', async t => {
  let payload: unknown;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, payload));
  const rows = Array.from({ length: 5 }, (_, i) => ({ ...invitation, id: 301 + i }));

  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const run = async (page: number, data: unknown) => {
    payload = data;
    const result = await app.dispatch(app.events.privateMessage({ text: '/我的队伍邀请 ' + page, platform: 'qq-bot' }));

    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    assert.equal(requests.at(-1)?.listPage, 'v1/' + page);
    assert.deepEqual(requests.at(-1)?.body.arguments, {});
    const { text, commands } = inspectMessage(result.messages[0].nodes);

    return { text, commands };
  };

  for (const page of [1, 2, 99]) {
    const start = (Math.min(3, page) - 1) * 2;
    const compact = await run(page, { total: 5, invitations: rows.slice(start, start + 2) });

    assert.ok(compact.commands.includes('/队伍邀请同意 ' + (301 + start)));
    assert.deepEqual(compact, await run(page, { access, invitations: rows }));
  }
  assert.ok((await run(2, { total: 5, invitations: [] })).text.includes('加载失败'));
  assert.equal(requests.length, 7);
});
