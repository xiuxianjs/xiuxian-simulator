import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import calendar from '../../src/response/signIn/calendar/res';
import daily from '../../src/response/signIn/daily/res';
import hub from '../../src/response/signIn/hub/res';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });

for (const text of ['/签到日历 日常', '/签到日历 日期 3', '/签到概览']) {
  test(`${text}只调用查看业务并返回可发送日历节点`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
      title: '日常签到日历', blocks: [{ text: '本月累计6天\n再签到1天 → 宝箱 ×1', buttons: [{ label: '日期奖励', command: '/签到日历 日期' }] }],
      buttons: [{ label: '返回签到', command: '/签到概览' }]
    }));
    const result = await app.runHandler(calendar, app.events.groupMessage({ text, platform: 'qq-bot' }));
    assert.equal(requests.length, 1);
    assert.equal(requests[0].path, '/api/v2/robot/business/checkin.view');
    const args = requests[0].body.arguments as { scope: string; page: number };
    assert.equal(args.scope, text.includes('概览') ? 'overview' : text.includes('日期') ? 'dates' : 'daily');
    assert.equal(args.page, text.includes('日期') ? 3 : 0);
    const sent = result.messages[0];
    assert.ok(sent.text.includes('宝箱 ×1'));
    assert.ok(sent.commands.includes('/签到概览'));
    assert.ok(!sent.commands.includes('/签到'));
    assert.ok(sent.nodes.length);
    assert.equal(result.actions[sent.actionIndex].results?.[0].code, ResultCode.Ok);
  });
}

test('日期与累计同名奖励分别展示，称号有效期不丢失', async t => {
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, {
    accumulatedDays: 7, issued: [{ type: 'item', name: '宝箱', amount: 2 }, { type: 'item', name: '宝箱', amount: 3 }],
    dateIssued: [{ type: 'item', name: '宝箱', amount: 2 }], accumulatedIssued: [{ type: 'item', name: '宝箱', amount: 3 }],
    progressText: '本月累计7天\n🎁 再签到7天 → 下一档奖励', titleReward: { message: '称号有效期更新至：2026-11-08' }, repeatSuffix: '', ritualText: ''
  }));
  const result = await app.runHandler(daily, app.events.privateMessage({ text: '/日常签到', platform: 'qq-bot' }));
  const sent = result.messages[0];
  assert.ok(sent.text.includes('今日奖励：宝箱 ×2'));
  assert.ok(sent.text.includes('累计奖励已到账：宝箱 ×3'));
  assert.ok(sent.text.includes('2026-11-08'));
  assert.ok(sent.text.includes('再签到7天'));
  assert.doesNotMatch(sent.text, /本月累计7天|🎁/);
  assert.ok(sent.commands.includes('/签到日历 日常'));
  assert.equal(result.actions[sent.actionIndex].results?.[0].code, ResultCode.Ok);
});

test('跳过签到仍有所属日历，未加入宗门不用成功标记', async t => {
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, { results: [
    { name: '日常签到', status: 'skip', message: '今日已签到\n再签到1天 → 宝箱 ×1' },
    { name: '宗门签到', status: 'skip', message: '未加入宗门' }
  ] }));
  const result = await app.runHandler(hub, app.events.groupMessage({ text: '/签到', platform: 'qq-bot' }));
  const sent = result.messages[0];
  assert.ok(sent.commands.includes('/签到日历 日常'));
  assert.ok(!sent.text.includes('✅ 宗门'));
  assert.equal(result.actions[sent.actionIndex].results?.[0].code, ResultCode.Ok);
  const quotes = sent.nodes.flatMap(node => node.type === 'Markdown' ? node.value.filter(child => child.type === 'MD.blockquote') : []);
  const first = quotes[0];
  assert.equal(first.type, 'MD.blockquote');
  if (first.type !== 'MD.blockquote' || !Array.isArray(first.value)) throw new Error('Missing quote');
  const detail = inspectMessage([{ type: 'Markdown', value: first.value }]);
  assert.ok(detail.text.includes('日常签到'));
  assert.ok(detail.commands.includes('/签到日历 日常'));
});

for (const privateChat of [false, true]) {
  test('混合版本日历仅保留一个统一签到按钮 ' + (privateChat ? '私聊' : '群聊'), async t => {
    const commands = ['/日常签到', '/新人签到', '/登仙台签到', '/新人狂欢签到', '/初入仙途签到', '/签到', '/签到概览'];
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
      title: '签到日历', blocks: [{ text: '今日待签到', buttons: [] }],
      buttons: commands.map(command => ({ label: command.slice(1), command }))
    }));
    const options = { text: '/签到日历 日常', platform: 'qq-bot' };
    const result = await app.runHandler(calendar, privateChat ? app.events.privateMessage(options) : app.events.groupMessage(options));
    assert.deepEqual(requests.map(row => row.path), ['/api/v2/robot/business/checkin.view']);
    assert.equal(result.messages[0].commands.filter(cmd => cmd === '/一键日常').length, 1);
    assert.ok(result.messages[0].commands.includes('/签到概览'));
    assert.ok(!result.messages[0].commands.some(cmd => commands.slice(0, 5).includes(cmd)));
  });
}

test('日常签到区分已签到与结果待核对，只提供日历和返回入口', async t => {
  let reason = '今日已签到\n本月累计7天\n再签到7天 → 宝箱 ×1';
  const { app, requests } = await gameFixture(t, r => reason
    ? businessEnvelope(r.bid, undefined, [{ title: '', heading: '', text: reason, buttons: [], advice: [] }])
    : businessEnvelope(r.bid, {}));
  const run = async () => inspectMessage((await app.runHandler(daily, app.events.groupMessage({ text: '/日常签到', platform: 'qq-bot' }))).messages[0].nodes);
  const repeated = await run();
  assert.match(repeated.text, /状态：今日已签到/);
  assert.match(repeated.text, /本月累计7天/);
  assert.match(repeated.text, /宝箱 ×1/);
  assert.doesNotMatch(repeated.text, /签到成功|已到账/);
  reason = '';
  const unknown = await run();
  assert.match(unknown.text, /结果待核对/);
  for (const view of [repeated, unknown]) {
    assert.ok(view.commands.includes('/签到日历 日常') && view.commands.includes('/签到概览'));
    assert.ok(!view.commands.includes('/日常签到') && !view.commands.includes('/签到'));
    assert.deepEqual(view.commands.slice(-5), ['/我','/属性面板','/查看主线','/我的活动','/商店']);
  }
  assert.equal(requests.length, 2);
});
