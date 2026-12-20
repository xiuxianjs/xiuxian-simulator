import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => {
  mock.timers.reset();
  await shutdownLogger();
});

const reference = 'r1_19_cv_x4d2_1234567890abcdef12345678';

test('怡红院听曲由服务端报价，原确认按钮往返后可看残谱', async t => {
  const { app, requests } = await gameFixture(t, request => {
    const { mode } = request.body.arguments as { mode: string };
    const data = {
      home: { title: '怡红院', text: '气血：240／1,680', buttons: [{ label: '前去听曲', command: '/怡红院 听曲' }] },
      listen: {
        title: '怡红院 · 听曲',
        text: '曲目：《听雨》',
        blocks: [{ text: '曲终：85% · 0 修为\n余音有悟：10% · 41 修为\n曲中顿悟：5% · 747 修为', quoted: true }],
        buttons: [{ label: '听这一曲', command: '/怡红院 确认 ' + reference }]
      },
      confirm: { title: '听曲 · 曲中顿悟', text: '修为：+747', buttons: [{ label: '看看残谱', command: '/怡红院 残谱 ' + reference }] },
      verse: { title: '失传的下阕', text: '曲师将残谱在灯下展开。', buttons: [{ label: '返回怡红院', command: '/怡红院' }] }
    }[mode];
    assert.ok(data, mode);
    return businessEnvelope(request.bid, { ...data, heading: '', advice: [] });
  });
  await app.mount({ responseRouter: router });
  let command = '/怡红院';
  for (const [text, nextCommand, mode] of [
    ['气血：240／1,680', '/怡红院 听曲', 'home'],
    ['曲中顿悟：5% · 747 修为', '/怡红院 确认 ' + reference, 'listen'],
    ['修为：+747', '/怡红院 残谱 ' + reference, 'confirm'],
    ['曲师将残谱在灯下展开。', '/怡红院', 'verse']
  ]) {
    const result = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1, command);
    const output = result.messages[0];
    assert.equal(result.actions[output.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(output.nodes);
    assert.ok(view.text.includes(text), view.text);
    assert.ok(view.commands.includes(nextCommand));
    assert.ok(view.commands.every(value => [...value].length <= 80));
    assert.equal(requests.at(-1)?.path, '/api/v2/robot/business/vitality.command');
    assert.deepEqual(requests.at(-1)?.body.arguments, mode === 'confirm' || mode === 'verse' ? { mode, reference } : { mode });
    command = nextCommand;
  }
});

test('我的活动在个人页提供怡红院入口', async t => {
  const { app } = await gameFixture(t, request => {
    assert.equal(request.path, '/api/v2/robot/business/activity.hub');
    return businessEnvelope(request.bid, {
      limitedEvent: { activeCount: 0 },
      access: { hasGuild: false, canAccessOverseasIsland: false },
      newcomerVisible: false,
      giftCodesVisible: false,
      guildSecretRealmWar: { phase: 'LOCKED', activeStartAt: '', activeEndAt: '', maxAttackPerWeek: 0, remainingAttackCount: 0 }
    });
  });
  await app.mount({ responseRouter: router });
  const result = await app.dispatch(app.events.privateMessage({ text: '/我的活动', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(result.messages.length, 1);
  const output = result.messages[0];
  assert.equal(result.actions[output.actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(output.nodes);
  assert.ok(view.commands.includes('/怡红院'));
  assert.match(view.text, /调息、勾栏与听曲/);
});

test('Go 服务真实响应通过机器人构建产物渲染，重复确认只提示已结算', {
  skip: !process.env.XIUXIAN_VITALITY_WIRE_FIXTURE || !process.env.XIUXIAN_VITALITY_BOT_ARTIFACT
}, async t => {
  const fixture = process.env.XIUXIAN_VITALITY_WIRE_FIXTURE!;
  const artifact = process.env.XIUXIAN_VITALITY_BOT_ARTIFACT!;
  const samples = JSON.parse(readFileSync(fixture, 'utf8')) as Array<{
    command: string;
    arguments: Record<string, string>;
    wire: { data: { data: unknown } };
  }>;
  assert.equal(samples.length, 4);
  const { default: handler } = await import(pathToFileURL(artifact).href);
  let index = 0;
  const { app, requests } = await gameFixture(t, request => {
    const sample = samples[index++];
    assert.equal(request.path, '/api/v2/robot/business/vitality.command');
    assert.deepEqual(request.body.arguments, sample.arguments);
    return businessEnvelope(request.bid, sample.wire.data.data);
  });
  const rendered: string[] = [];
  for (const sample of samples) {
    const result = await app.runHandler(handler, app.events.privateMessage({ text: sample.command, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const output = result.messages[0];
    assert.equal(result.actions[output.actionIndex].results?.[0].code, ResultCode.Ok);
    rendered.push(inspectMessage(output.nodes).text);
  }
  assert.equal(requests.length, samples.length);
  assert.match(rendered[0], /气血：100／550/);
  assert.match(rendered[1], /曲终：85%/);
  assert.match(rendered[2], /消耗：60 气血/);
  assert.match(rendered[2], /气血：40／550/);
  assert.match(rendered[3], /状态：这笔已结算/);
  assert.match(rendered[3], /再次确认不会扣气血或增加修为。/);
  assert.doesNotMatch(rendered[3], /气血：40／550|修为：\+/);
});

test('道侣原入口支持已选档提交，其他参数只提示用法', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
    title: '道侣 · 双修', heading: '', text: '双方各消耗 60 气血', buttons: [], advice: []
  }));
  await app.mount({ responseRouter: router });
  for (const [command, args] of [
    ['/双修 60', { mode: 'dual', cost: 60 }],
    ['/双修 确认 ' + reference, { mode: 'confirm', reference }]
  ] as const) {
    const result = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    assert.match(inspectMessage(result.messages[0].nodes).text, /双方各消耗 60 气血/);
    assert.equal(requests.at(-1)?.path, '/api/v2/robot/business/vitality.command');
    assert.deepEqual(requests.at(-1)?.body.arguments, args);
  }
  const before = requests.length;
  const invalid = await app.dispatch(app.events.privateMessage({ text: '/双修 999', platform: 'qq-bot' }));
  assert.equal(requests.length, before);
  assert.match(inspectMessage(invalid.messages[0].nodes).text, /可用档位/);
});
