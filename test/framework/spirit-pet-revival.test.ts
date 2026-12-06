import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('还魂灯从历史复活寿尽灵宠，显示30天和万宝楼入口', async t => {
  const ref = 'r1_1_sp_abc_123456789012345678901234';
  const pet = { id: 9, displayName: '万毒蟾', state: 'dead', realmName: '筑基初期', remainingSeconds: 0, bloodline: 1, rank: 0, affection: 0, relation: '陌生', canRevive: true };
  const quote = {
    petId: 9, displayName: pet.displayName, kind: 'revive', confirmationRef: ref,
    cost: { materials: [{ itemId: 902, quantity: 1 }], spiritStones: 0 },
    materialNames: { 902: '还魂灯' }, life: { beforeSeconds: 0, afterSeconds: 30 * 24 * 3600, addedDays: 30 }
  };
  let missing = false;
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.history':
        return businessEnvelope(request.bid, { page: 1, pages: 1, total: 2, pets: [pet, { ...pet, id: 10, state: 'devoured', canRevive: false }] });
      case 'spirit-pet.detail':
        return businessEnvelope(request.bid, pet);
      case 'spirit-pet.growth-preview':
        return missing ? businessEnvelope(request.bid, undefined, [{
          title: '灵宠复活', text: '还魂灯需要 1，现有 0，还差 1', heading: '', advice: [],
          buttons: [{ label: '前往万宝楼', command: '/商店 万宝楼 搜索 还魂灯' }, { label: '返回灵宠', command: '/灵宠详情 9' }]
        }]) : businessEnvelope(request.bid, quote);
      case 'spirit-pet.growth-confirm':
        return businessEnvelope(request.bid, { pet: { ...pet, state: 'storage' }, growth: quote });
      default:
        throw new Error(`unexpected operation ${request.path}`);
    }
  });
  await app.mount({ responseRouter: router });
  const send = async (text: string) => {
    const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    return message;
  };

  const history = await send('/灵宠历史');
  assert.ok(history.commands.includes('/灵宠复活 9'));
  assert.ok(!history.commands.includes('/灵宠复活 10'));
  assert.ok((await send('/灵宠详情 9')).commands.includes('/灵宠复活 9'));

  const preview = await send('/灵宠复活 9');
  assert.deepEqual(requests.at(-1)?.body.arguments, { petId: 9, kind: 'revive' });
  assert.match(preview.text, /灵宠复活预览[\s\S]*余寿：30 天[\s\S]*还魂灯 ×1/);
  const confirm = `/确认灵宠复活 ${ref}`;
  assert.ok(preview.commands.includes(confirm));
  assert.ok(preview.commands.includes(`/取消灵宠预览 ${ref}`));
  const receipt = await send(confirm);
  assert.match(receipt.text, /灵宠已复活[\s\S]*30 天[\s\S]*还魂灯 ×1/);
  assert.deepEqual(requests.at(-1)?.body.arguments, { confirmationRef: ref });
  assert.ok(receipt.commands.includes('/我的灵宠'));

  missing = true;
  const shortage = await send('/灵宠复活 9');
  assert.match(shortage.text, /需要 1，现有 0，还差 1/);
  assert.ok(shortage.commands.includes('/商店 万宝楼 搜索 还魂灯'));
  assert.ok(shortage.commands.includes('/灵宠详情 9'));
  assert.ok(!shortage.commands.includes(confirm));
});
