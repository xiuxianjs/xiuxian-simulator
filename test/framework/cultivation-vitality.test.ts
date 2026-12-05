import assert from 'node:assert/strict';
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
