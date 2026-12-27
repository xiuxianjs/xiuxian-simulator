import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import spring from '../../src/response/springFestival/res';
import { businessEnvelope, gameFixture } from './fixture';

after(async () => {
  await shutdownLogger();
});

test('新春群聊和私聊只投递一个气泡，选择按钮、分页和返回均可用', async t => {
  const data = {
    title: '旧事 · 梅花灯',
    lines: ['进度：2/9'],
    buttons: Array.from({ length: 7 }, (_, i) => ({ label: '查看', command: '/新春 旧事 ' + (8 + i) })),
    back: '/新春',
    week: 2,
    weeks: 3
  };
  const { app } = await gameFixture(t, request => {
    assert.ok(request.path.endsWith('/activity.spring'));
    return businessEnvelope(request.bid, data);
  });
  for (const makeEvent of [app.events.groupMessage, app.events.privateMessage]) {
    const result = await app.runHandler(spring, makeEvent({ text: '/新春 图鉴 2', platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(message.nodes);
    for (const command of ['/新春', '/新春 图鉴 1', '/新春 图鉴 3', ...data.buttons.map(b => b.command)]) {
      assert.ok(view.commands.includes(command), command);
    }
    assert.ok(view.commands.every(command => [...command].length <= 80));
  }
});

test('年报在群消息中不显示个人数据，消息指令不回显', async t => {
  const data = { title: '2026 · 修仙年报', lines: ['签到：357 天'], buttons: [], back: '/新春', art: 'report' };
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  const result = await app.runHandler(spring, app.events.groupMessage({ text: '/新春 年报 无害占位词', platform: 'qq-bot' }));
  assert.equal(result.messages.length, 1);
  const view = inspectMessage(result.messages[0].nodes);
  assert.match(view.text, /私聊/);
  assert.doesNotMatch(JSON.stringify(result.messages[0].nodes), /无害占位词|357/);
  assert.ok(requests[0].body.channelId);
});

test('拒绝超过八十字符的伪造购买指令', async t => {
  const data = {
    title: '年货',
    lines: ['状态：可选'],
    buttons: [{ label: '确认购买', command: '/新春 购买 r1_' + 'a'.repeat(70) + '_nys_123_0123456789abcdef01234567' }],
    back: '/新春'
  };
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  const result = await app.runHandler(spring, app.events.groupMessage({ text: '/新春 年货', platform: 'qq-bot' }));
  assert.ok(result.messages.every(m => !inspectMessage(m.nodes).commands.some(c => c.includes('购买'))));
});

test('原玩法回执合并一次新春提示，无额外群消息', async t => {
  const panel = { title: '收竿', lines: ['收获：锦鲤'], buttons: [], back: '/新春' };
  const { app } = await gameFixture(t, r => ({ ...businessEnvelope(r.bid, panel), springHint: '新春：梅花灯已记，周礼可查 · 可预看冰装' }));
  const result = await app.runHandler(spring, app.events.groupMessage({ text: '/新春', platform: 'qq-bot' }));

  assert.equal(result.messages.length, 1);
  const view = inspectMessage(result.messages[0].nodes);

  assert.ok(view.commands.includes('/新春 九灯'));
  assert.equal(view.text.split('可预看冰装').length, 2);
});
