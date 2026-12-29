import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('移出牧场预览展示余寿与出战影响，确认提交原凭据', async t => {
  const reference = 'r1_1_po_m1_1234567890abcdef12345678';
  const pet = { id: 15, name: '赤纹狐', remainingSeconds: 3600, selected: true };
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.move-out-preview':
        return businessEnvelope(request.bid, { pet, confirmationRef: reference });
      case 'spirit-pet.preview-exit':
        return businessEnvelope(request.bid, { state: 'completed', kind: 'po', petId: 15 });
      case 'spirit-pet.move-out-confirm':
        return businessEnvelope(request.bid, { moveOut: { ...pet, remainingSeconds: 3540 } });
      default:
        throw new Error(`unexpected operation ${request.path}`);
    }
  });
  await app.mount({ responseRouter: router });
  const dispatch = async (text: string) => {
    const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    return result.messages[0];
  };

  const quote = await dispatch('/灵宠迁移 15 移出');
  assert.match(quote.text, /赤纹狐 #15[\s\S]+剩余寿命：1 小时 0 分钟[\s\S]+解除该灵宠出战/);
  assert.ok(quote.commands.includes(`/取消灵宠预览 ${reference}`));
  const confirm = `/确认灵宠移出 ${reference}`;
  assert.ok(quote.commands.includes(confirm));
  assert.deepEqual(requests[0].body.arguments, { petId: 15 });
  const receipt = await dispatch(confirm);
  assert.match(receipt.text, /已移出灵宠山[\s\S]+剩余寿命：0 小时 59 分钟[\s\S]+配装保存在出战位/);
  assert.equal(requests[1].petBubble, 'v1');
  assert.deepEqual(requests[1].body.arguments, { confirmationRef: reference });
  const exited = await dispatch(`/取消灵宠预览 ${reference}`);
  assert.match(exited.text, /操作已经提交/);
  assert.ok(exited.commands.includes('/灵宠详情 15'));
  assert.deepEqual(requests[2].body.arguments, { confirmationRef: reference });
});
