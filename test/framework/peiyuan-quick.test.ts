import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import router from '../../src/router';
import { goTestFixture } from '../helpers/go-fixture.mjs';
import { gameFixture } from './fixture';

after(shutdownLogger);

test('一键服用用真实 Go 回执渲染汇总，确认和取消按钮提交原引用', async t => {
  const tmp = mkdtempSync(join(tmpdir(), 'xiuxian-quick-peiyuan-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const wirePath = join(tmp, 'wire.json');
  goTestFixture(['test', './internal/httpapi', '-run', '^TestRobotBusinessPeiyuanQuick$', '-count=1'], {
    cwd: fileURLToPath(new URL('../../../xiuxian-game-server/', import.meta.url)),
    env: { ...process.env, XIUXIAN_PEIYUAN_QUICK_WIRE: wirePath }
  });
  const samples = JSON.parse(readFileSync(wirePath, 'utf8')) as Array<{
    command: string;
    arguments: Record<string, string>;
    wire: { data: Record<string, unknown> & { middleware: { identity: Record<string, unknown> } } };
  }>;
  const [first, confirm, short, all, cancel] = [0, 3, 5, 6, 7].map(index => samples[index]);
  assert.equal(first.command, '/一键服用 陪元丹 100');
  assert.equal(all.command, '/一键服用 培元丹');

  let current = first;
  const { app, requests } = await gameFixture(t, ({ bid }) => ({
    ...current.wire.data,
    middleware: { ...current.wire.data.middleware, identity: { ...current.wire.data.middleware.identity, bid } }
  }));
  await app.mount({ responseRouter: router });

  async function show(sample: typeof first, command = sample.command) {
    current = sample;
    const dispatch = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.deepEqual(dispatch.errors, []);
    assert.equal(dispatch.messages.length, 1);
    const message = dispatch.messages[0];
    assert.equal(dispatch.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    assert.equal(requests.at(-1)?.path, '/api/v2/robot/business/peiyuan.quick');
    assert.deepEqual(requests.at(-1)?.body.arguments, sample.arguments);
    const view = inspectMessage(message.nodes);
    assert.ok(view.commands.every(value => [...value].length <= 80));
    assert.doesNotMatch(view.text, /第\d+颗|各颗明细/);
    return view;
  }

  const preview = await show(first);
  assert.match(preview.text, /已消耗：100 颗/);
  assert.match(preview.text, /结果：保留 100 个，舍弃 0 个/);
  assert.match(preview.text, /取消或超时，丹药不返还/);
  const confirmCommand = preview.commands.find(command => command.startsWith('/一键服用 确认 '));
  assert.equal(confirmCommand, confirm.command);
  assert.match((await show(confirm, confirmCommand)).text, /已确认/);
  const shortage = await show(short);
  assert.match(shortage.text, /还差：1 颗/);
  assert.ok(shortage.commands.some(command => command.startsWith('/物品详情 ') && command.endsWith(' 40')));
  const remaining = await show(all);
  assert.match(remaining.text, /已消耗：40 颗/);
  const cancelCommand = remaining.commands.find(command => command.startsWith('/一键服用 取消 '));
  assert.equal(cancelCommand, cancel.command);
  assert.match((await show(cancel, cancelCommand)).text, /五维无变化/);

  const invalid = await app.dispatch(app.events.privateMessage({ text: '/一键服用 培元丹 -1', platform: 'qq-bot' }));
  assert.equal(invalid.messages.length, 1);
  assert.match(inspectMessage(invalid.messages[0].nodes).text, /正整数颗数/);
  assert.equal(requests.length, 5);
});
