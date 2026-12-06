import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { basename } from 'node:path';
import { after, test } from 'node:test';
import { createResult, ResultCode, shutdownLogger } from 'alemonjs';
import { createMarkdownText } from '../../node_modules/@alemonjs/qq-bot/lib/format.js';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('战宠面板把当前血脉对应的 QQ 素材放在名称上方，仅发送一条气泡', async t => {
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, panel));
  const active = {
    petId: 8, petName: '返祖冥羽鸦', petSpecies: 'mingyuya', petBloodline: 5,
    petRealm: '合体初期', life: 500, physicalAttack: 10, magicAttack: 12,
    physicalDefense: 10, magicDefense: 10, speed: 5
  };
  let panel: Partial<typeof active> & { blockReason?: string } = active;
  let uploadFailure: 'none' | 'gif' | 'both' = 'none';
  const uploads: string[] = [];
  app.actions.on('media.resource.upload', request => {
    const { source, usage } = request.payload.params as { usage: string; source: { filePath: string; name: string } };
    assert.equal(usage, 'markdown');
    assert.ok(statSync(source.filePath).isFile());
    assert.equal(source.name, basename(source.filePath));
    uploads.push(source.name);
    return uploadFailure === 'both' || (uploadFailure === 'gif' && source.name.endsWith('.gif')) ? [createResult(ResultCode.Fail, 'offline material failure')] : [createResult(ResultCode.Ok, 'ok', {
      kind: 'media-resource', type: 'image', id: 'portrait-1', usage: 'markdown',
      reference: 'qqbot-media://image/v1/portrait-1', owner: { platform: 'qq-bot', botId: '100017' }
    })];
  });
  await app.mount({ responseRouter: router });

  const show = async (command: string, privateChat: boolean) => {
    const event = privateChat ? app.events.privateMessage : app.events.groupMessage;
    const result = await app.dispatch(event({ platform: 'qq-bot', botId: '100017', text: command }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    return {
      commands: message.commands,
      markdown: message.nodes.flatMap(node => node.type === 'Markdown'
        ? [createMarkdownText(node.value, privateChat ? 'c2c' : 'group')] : []).join('\n')
    };
  };

  const group = await show('/战宠', false);
  assert.match(group.markdown, /灵宠面板[\s\S]*!\[text #192px #166px\]\(qqbot-media:\/\/image\/v1\/portrait-1\)[\s\S]*返祖冥羽鸦.*#8/);
  assert.ok(group.commands.includes('/灵宠出战 取消'));
  assert.deepEqual(uploads, ['mingyuya-shen.gif']);

  panel = { ...active, petBloodline: 4 };
  const privateBubble = await show('/灵宠面板', true);
  assert.match(privateBubble.markdown, /qqbot-media:\/\/image\/v1\/portrait-1/);
  assert.deepEqual(uploads, ['mingyuya-shen.gif', 'mingyuya-qi.gif']);

  for (const data of [{}, { ...active, petBloodline: undefined }, { ...active, petSpecies: 'retired' }, { ...active, blockReason: '境界过高' }]) {
    panel = data;
    assert.doesNotMatch((await show('/战宠', false)).markdown, /qqbot-media/);
  }
  assert.equal(uploads.length, 2);

  panel = active;
  uploadFailure = 'gif';
  const staticFallback = await show('/战宠面板', false);
  assert.match(staticFallback.markdown, /#192px #192px/);
  assert.deepEqual(uploads.slice(-2), ['mingyuya-shen.gif', 'mingyuya-shen.png']);

  uploadFailure = 'both';
  const fallback = await show('/战宠面板', false);
  assert.doesNotMatch(fallback.markdown, /qqbot-media/);
  assert.match(fallback.markdown, /返祖冥羽鸦[\s\S]*状态：出战中/);
  assert.ok(fallback.commands.includes('/灵宠出战 取消'));
  assert.deepEqual(uploads.slice(-2), ['mingyuya-shen.gif', 'mingyuya-shen.png']);
  assert.equal(uploads.length, 6);
});

test('普通签到与一键签到都展示同行灵宠的 GIF', async t => {
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, {
    results: [{ name: '日常签到', status: 'done', message: '签到成功' }],
    pet: { name: '金甲鹿', species: 'jinjialu', bloodline: 2, realm: '筑基初期', status: '已设为出战' }
  }));
  const uploads: string[] = [];
  app.actions.on('media.resource.upload', request => {
    const { source } = request.payload.params as { source: { name: string; filePath: string } };
    assert.ok(statSync(source.filePath).isFile());
    uploads.push(source.name);
    return [createResult(ResultCode.Ok, 'ok', {
      kind: 'media-resource', type: 'image', usage: 'markdown', id: 'checkin-pet',
      reference: 'qqbot-media://image/v1/checkin-pet', owner: { platform: 'qq-bot', botId: '100017' }
    })];
  });
  await app.mount({ responseRouter: router });

  for (const text of ['/签到', '/一键签到']) {
    const result = await app.dispatch(app.events.privateMessage({ platform: 'qq-bot', botId: '100017', text }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const markup = message.nodes.flatMap(node => node.type === 'Markdown' ? [createMarkdownText(node.value, 'c2c')] : []).join('\n');
    assert.match(markup, /#192px #166px.*qqbot-media:\/\/image\/v1\/checkin-pet[\s\S]*金甲鹿/);
    assert.ok(message.commands.includes('/灵宠面板'));
  }
  assert.deepEqual(uploads, ['jinjialu-ling.gif', 'jinjialu-ling.gif']);
});
