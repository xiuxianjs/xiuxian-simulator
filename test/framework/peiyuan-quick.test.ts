import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test } from 'node:test';
import type { ApiRequestData } from '@alemonjs/qq-bot';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { C2C_MESSAGE_CREATE, GROUP_AT_MESSAGE_CREATE } from '../../node_modules/@alemonjs/qq-bot/lib/sends.js';
import router from '../../src/router';
import type { TianshuContent } from '../../src/api/bot/tianshu-content';
import { startFeatureVisibility } from '../../src/utils/featureVisibility';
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

  const catalogueOutput = goTestFixture(['test', './internal/service', '-run', '^TestTianshuPresentationCommandBoundaryFixture$', '-v', '-count=1'], {
    cwd: fileURLToPath(new URL('../../../xiuxian-game-server/', import.meta.url)),
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024
  });
  const lastRealm = [...catalogueOutput.matchAll(/TIANSHU_PRESENTATION_BOUNDARY=(.+)/g)].at(-1);
  assert.ok(lastRealm);
  const { content } = JSON.parse(lastRealm[1]) as { content: TianshuContent };
  assert.equal(content.commandFeatures?.['确认培元丹'], 'items');
  assert.equal(content.commandFeatures?.['取消培元丹'], 'maintenance');
  assert.ok(content.featureCatalog);
  const features = Object.fromEntries(content.featureCatalog.flatMap(group => group.features.map(feature => [feature.id, feature.realmReached && feature.visible])));

  let current = first;
  const { app, requests } = await gameFixture(t, ({ bid, path }) => {
    if (path === '/api/v1/content/tianshu') return content;
    if (path === '/api/v1/content/tianshu?view=access') return { gateVersion: 1, features };
    return {
      ...current.wire.data,
      middleware: { ...current.wire.data.middleware, identity: { ...current.wire.data.middleware.identity, bid } }
    };
  });
  await app.mount({ responseRouter: router });
  const startup = await app.invoke(app.events.groupMessage({ platform: 'qq-bot' }), startFeatureVisibility);
  assert.deepEqual(startup.errors, []);
  assert.equal(requests[0]?.path, '/api/v1/content/tianshu');
  const businessRequests = () => requests.filter(request => request.path === '/api/v2/robot/business/peiyuan.quick');

  async function show(sample: typeof first, command = sample.command, isPrivate = true) {
    current = sample;
    const event = isPrivate
      ? app.events.privateMessage({ text: command, platform: 'qq-bot' })
      : app.events.groupMessage({ text: command, platform: 'qq-bot' });
    const dispatch = await app.dispatch(event);
    assert.deepEqual(dispatch.errors, []);
    assert.equal(dispatch.messages.length, 1);
    const message = dispatch.messages[0];
    assert.equal(dispatch.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    assert.deepEqual(businessRequests().at(-1)?.body.arguments, sample.arguments);
    const view = inspectMessage(message.nodes);
    assert.ok(view.commands.every(value => [...value].length <= 80));
    assert.doesNotMatch(view.text, /第\d+颗|各颗明细/);
    const sent: ApiRequestData[] = [];
    const send = async (_id: string, payload: ApiRequestData) => {
      sent.push(payload);
      return { id: 'qq-receipt' };
    };
    const client = { usersOpenMessages: send, groupOpenMessages: send } as Parameters<typeof C2C_MESSAGE_CREATE>[0];
    const receipt = await app.run(() => {
      if (isPrivate) {
        return C2C_MESSAGE_CREATE(client, event, message.nodes);
      }
      const channelId = 'ChannelId' in event ? event.ChannelId : undefined;
      assert.ok(typeof channelId === 'string');
      return GROUP_AT_MESSAGE_CREATE(client, { ...event, ChannelId: channelId }, message.nodes);
    });
    assert.equal(receipt[0]?.code, ResultCode.Ok);
    assert.equal(sent.length, 1);
    return { ...view, payload: sent[0] };
  }

  const preview = await show(first);
  assert.match(preview.text, /已消耗：100 颗/);
  assert.match(preview.text, /结果：保留 100 个，舍弃 0 个/);
  assert.match(preview.text, /取消或超时，丹药不返还/);
  function previewActions(payload: ApiRequestData) {
    assert.equal(payload.msg_type, 2);
    assert.ok(payload.markdown?.content);
    assert.match(payload.markdown.content, /请点击下方「确认」应用本次效果/);
    assert.doesNotMatch(payload.markdown.content, /qqbot-cmd-(input|enter)/);
    const rows = payload.keyboard?.content?.rows;
    assert.ok(rows && rows.length >= 2);
    const [actions, navigation] = rows;
    assert.deepEqual(actions.buttons.map(button => button.render_data.label), ['确认', '取消']);
    assert.ok(actions.buttons.every(button => button.action.type === 2 && button.action.enter === true));
    assert.deepEqual(navigation.buttons.map(button => button.render_data.label), ['我', '战', '本', '动', '店']);
    return actions.buttons.map(button => {
      const command = button.action.data;
      assert.ok(typeof command === 'string' && [...command].length <= 80);
      return command;
    });
  }

  const [confirmCommand] = previewActions(preview.payload);
  assert.equal(confirmCommand, confirm.command);
  assert.match((await show(confirm, confirmCommand)).text, /已确认/);
  const shortage = await show(short);
  assert.match(shortage.text, /还差：1 颗/);
  assert.ok(shortage.commands.some(command => command.startsWith('/物品详情 ') && command.endsWith(' 40')));
  const remaining = await show(all, all.command, false);
  assert.match(remaining.text, /已消耗：40 颗/);
  const [, cancelCommand] = previewActions(remaining.payload);
  assert.equal(cancelCommand, cancel.command);
  assert.match((await show(cancel, cancelCommand, false)).text, /五维无变化/);

  const invalid = await app.dispatch(app.events.privateMessage({ text: '/一键服用 培元丹 -1', platform: 'qq-bot' }));
  assert.equal(invalid.messages.length, 1);
  assert.match(inspectMessage(invalid.messages[0].nodes).text, /正整数颗数/);
  const truncated = await app.dispatch(app.events.privateMessage({ text: confirmCommand.slice(0, -1), platform: 'qq-bot' }));
  assert.equal(truncated.messages.length, 1);
  assert.equal(businessRequests().length, 5);
  assert.ok(requests.some(request => request.path === '/api/v1/content/tianshu?view=access'));

  features.items = false;
  const restricted = await show(first, first.command, false);
  assert.ok(restricted.commands.includes(confirmCommand), '天书隐藏物品入口时，仍保留服务端给出的确认按钮');
  assert.ok(restricted.commands.some(command => command.startsWith('/一键服用 取消 ')));
});
