import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());

test('单封和批量删除走原指令，确认使用服务端引用，回执保留常驻底栏', async t => {
  let mode = 'preview';
  const singleRef = 'r1_1_ed_abc_0123456789abcdef01234567';
  const batchRef = 'r1_1_ea_abc_0123456789abcdef01234567';
  const { app, requests } = await gameFixture(t, request => {
    const batch = request.path.endsWith('delete-all');
    if (mode === 'preview') return businessEnvelope(request.bid, {
      reference: batch ? batchRef : singleRef, ...(batch ? {} : { emailId: 101 }),
      count: batch ? 3 : 1, hasUnclaimedAttachments: !batch, confirmationExpiresInSeconds: 60
    });
    if (mode === 'done' || mode === 'partial') return businessEnvelope(request.bid, {
      ...(batch ? {} : { emailId: 101 }), count: batch ? 3 : 1, deleted: mode === 'partial' ? 2 : batch ? 3 : 1, total: batch ? 6 : 1
    });
    if (mode === 'unknown') return businessEnvelope(request.bid, {});
    return businessEnvelope(request.bid, undefined, [{ title: '', heading: '', text: mode === 'expired' ? '删除确认已失效，请返回邮件列表重新发起' : '暂无可删除的邮件', buttons: [], advice: [] }]);
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const [state, command, pattern, expected] of [
    ['preview', '/删除邮件 101', /删除后将无法领取/, { emailId: 101, preview: true }],
    ['preview', '/一键删除邮件', /已领取邮件或已读且无附件/, { preview: true }],
    ['done', `/删除邮件 确认 ${singleRef}`, /删除成功/, { reference: singleRef }],
    ['partial', `/一键删除邮件 确认 ${batchRef}`, /待核对：1 封/, { reference: batchRef }],
    ['expired', `/删除邮件 确认 ${singleRef}`, /确认失效/, { reference: singleRef }],
    ['empty', '/一键删除邮件', /暂无可删除邮件/, { preview: true }],
    ['unknown', `/一键删除邮件 确认 ${batchRef}`, /删除结果待核对/, { reference: batchRef }]
  ] as const) {
    mode = state;
    const result = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, pattern);
    assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
    assert.ok(view.commands.includes('/我的邮件'));
    assert.deepEqual(requests.at(-1)?.body.arguments, expected);
    if (state === 'preview') {
      const confirm = command.includes('一键') ? `/一键删除邮件 确认 ${batchRef}` : `/删除邮件 确认 ${singleRef}`;
      assert.ok(view.commands.includes(confirm));
      assert.match(view.text, /60秒内有效/);
      assert.ok([...confirm].length <= 80);
    } else {
      assert.ok(!view.commands.some(value => value.includes('删除邮件 确认')));
    }
  }
  assert.equal(requests.length, 7);
});
