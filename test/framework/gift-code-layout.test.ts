import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());

test('礼包码原路由区分兑换、过期、未开始、已兑换及待核对，保留五键', async t => {
  let mode = 'hub';
  const { app, requests } = await gameFixture(t, request => {
    if (mode === 'hub') return businessEnvelope(request.bid, { outcome: 'menu', hasPendingRewards: true });
    if (mode === 'usage') return businessEnvelope(request.bid, { outcome: 'usage' });
    if (mode === 'success') return businessEnvelope(request.bid, { outcome: 'result', kind: 'custom', data: {
      message: '兑换成功，奖励已发送至邮件', status: 'SUCCEEDED', rewardSummary: ['灵石 ×11'], emailId: 42
    } });
    if (mode === 'legacy') return businessEnvelope(request.bid, { outcome: 'result', kind: 'custom', data: { message: '兑换成功，奖励已发送至邮件' } });
    if (mode === 'malformed') return businessEnvelope(request.bid, { outcome: 'result', kind: 'custom', data: { message: '内部诊断占位词', status: 'PROCESSING' } });
    return businessEnvelope(request.bid, undefined, [{ title: '', heading: '', text: mode, buttons: [], advice: [] }]);
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const [state, cmd, pattern, commands] of [
    ['hub', '/兑换码', /输入发布方提供的真实兑换码/, ['/礼包码 ', '/领取邀请奖励', '/我的邮件', '/更多 福利']],
    ['usage', '/礼品码', /请输入礼包码/, ['/礼包码 ', '/我的邮件', '/兑换码']],
    ['success', '/礼包码 fixture', /兑换成功/, ['/查看邮件 42', '/我的邮件', '/兑换码']],
    ['legacy', '/礼品码 fixture', /兑换成功/, ['/我的邮件', '/兑换码']],
    ['礼包码不存在或已失效', '/礼包码 fixture', /无效或已失效/, ['/我的邮件', '/兑换码']],
    ['礼包码已过期', '/礼包码 fixture', /礼包码已过期/, ['/我的邮件', '/兑换码']],
    ['礼包码尚未开始兑换', '/礼包码 fixture', /尚未开始兑换/, ['/我的邮件', '/兑换码']],
    ['奖励已领取', '/礼包码 fixture', /礼包码已兑换/, ['/我的邮件', '/兑换码']],
    ['礼包码已领完', '/礼包码 fixture', /礼包名额已领完/, ['/我的邮件', '/兑换码']],
    ['malformed', '/礼包码 fixture', /兑换结果待核对/, ['/我的邮件', '/兑换码']],
    ['内部诊断占位词', '/礼包码 fixture', /兑换结果待核对/, ['/我的邮件', '/兑换码']]
  ] as const) {
    mode = state;
    const result = await app.dispatch(app.events.privateMessage({ text: cmd, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, pattern);
    assert.doesNotMatch(JSON.stringify(result.messages[0].nodes), /fixture|内部诊断占位词/iu);
    assert.deepEqual(view.commands, [...commands, ...globalNavigationCommands]);
    if (state === 'success') assert.match(view.text, /领取方式：打开邮件领取附件/);
    assert.deepEqual(requests.at(-1)?.body.arguments, state === 'hub' ? {} : { code: state === 'usage' ? '' : 'FIXTURE' });
  }
  assert.equal(requests.length, 11);
});
