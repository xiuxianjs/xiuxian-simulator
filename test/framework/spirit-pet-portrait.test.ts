import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { createMarkdownText } from '../../node_modules/@alemonjs/qq-bot/lib/format.js';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('战宠面板按服务端品种和血脉配置显示立绘，仅发送一条气泡', async t => {
  const active = {
    petId: 8, coTalent: '九幽 · 主人法术攻击 +3%、生命值 +3%', petName: '返祖冥羽鸦', petSpecies: 'mingyuya', petBloodline: 5,
    petRealm: '合体初期', life: 500, physicalAttack: 10, magicAttack: 12,
    physicalDefense: 10, magicDefense: 10, speed: 5
  };
  let panel: Partial<typeof active> & { blockReason?: string } = active;

  let catalogUnavailable = false;
  let divineImage = 'https://images.example.test/mingyuya-divine.png';
  const isCatalog = (path: string) => path.endsWith('/spirit-pet-portraits');
  const { app, requests } = await gameFixture(t, request => isCatalog(request.path)
    ? [
      { species: 'mingyuya', bloodline: 5, imageUrl: divineImage },
      { species: 'jiuweixihu', bloodline: 4, imageUrl: 'https://images.example.test/jiuweixihu-qi.png' },
      { species: 'mingyuya', bloodline: 4, imageUrl: 'https://images.example.test/mingyuya-exotic.png' }
    ]
    : businessEnvelope(request.bid, panel),
  request => catalogUnavailable && isCatalog(request.path) ? 503 : 200);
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
  assert.match(group.markdown, /灵宠面板[\s\S]*!\[text #192px #192px\]\(https:\/\/images\.example\.test\/mingyuya-divine\.png\)[\s\S]*返祖冥羽鸦.*#8/);
  assert.ok(group.commands.includes('/灵宠出战 取消'));
  assert.equal(requests.filter(request => isCatalog(request.path)).length, 1);

  panel = { ...active, petBloodline: 4 };
  const privateBubble = await show('/灵宠面板', true);
  assert.match(privateBubble.markdown, /https:\/\/images\.example\.test\/mingyuya-exotic\.png/);
  assert.equal(requests.filter(request => isCatalog(request.path)).length, 2);

  panel = { ...active, petName: '九尾汐狐', petSpecies: 'jiuweixihu', petBloodline: 4, coTalent: '九霄 · 主人物理攻击 +6%' };
  const fox = await show('/战宠', false);
  assert.match(fox.markdown, /jiuweixihu-qi\.png/);
  assert.match(fox.markdown, /九尾汐狐/);
  assert.ok(fox.markdown.includes('九霄'));

  panel = active;
  divineImage = 'https://images.example.test/edited(old).png';
  assert.match((await show('/战宠', false)).markdown, /edited%28old%29\.png/);

  for (const data of [{}, { ...active, petBloodline: undefined }, { ...active, petSpecies: 'retired' }, { ...active, blockReason: '境界过高' }]) {
    panel = data;
    assert.doesNotMatch((await show('/战宠', false)).markdown, /images\.example\.test/);
  }

  panel = active;
  catalogUnavailable = true;
  const fallback = await show('/战宠面板', false);
  assert.doesNotMatch(fallback.markdown, /images\.example\.test/);
  assert.match(fallback.markdown, /返祖冥羽鸦[\s\S]*状态：出战中/);
  assert.ok(fallback.commands.includes('/灵宠出战 取消'));
});

test('普通签到与一键签到保留签到回执，不展示同行灵宠或请求立绘', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
    results: [{ name: '日常签到', status: 'done', message: '签到成功' }],
    pet: { name: '金甲鹿', species: 'jinjialu', bloodline: 2, realm: '筑基初期', status: '已设为出战' }
  }));
  await app.mount({ responseRouter: router });

  for (const text of ['/签到', '/一键签到']) {
    const result = await app.dispatch(app.events.privateMessage({ platform: 'qq-bot', botId: '100017', text }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const markup = message.nodes.flatMap(node => node.type === 'Markdown' ? [createMarkdownText(node.value, 'c2c')] : []).join('\n');
    assert.match(markup, /签到成功/);
    assert.doesNotMatch(markup, /金甲鹿|已设为出战|#192px/);
    assert.ok(message.commands.includes('/签到概览'));
    assert.ok(!message.commands.includes('/灵宠面板') && !message.commands.includes('/我的灵宠'));
  }
  assert.ok(!requests.some(request => request.path.endsWith('/spirit-pet-portraits')));
});
