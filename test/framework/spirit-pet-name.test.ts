import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('灵宠命名由详情进入，经预览确认，凭据按钮只携带确认编号', async t => {
  const reference = `r1_${'z'.repeat(13)}_pn_${'a'.repeat(13)}_${'f'.repeat(24)}`;
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.detail':
        return businessEnvelope(request.bid, {
          id: 15, displayName: '返祖赤纹狐', state: 'storage', bloodline: 4, rank: 0,
          canName: true, canMove: true, canPlay: true, affection: 301, relation: '亲近', remainingSeconds: 300
        });
      case 'spirit-pet.name-preview':
        return businessEnvelope(request.bid, { petId: 15, currentName: '返祖赤纹狐', newName: '返祖赤霞', confirmationRef: reference });
      case 'spirit-pet.name-confirm':
        return businessEnvelope(request.bid, { pet: { id: 15 }, displayName: '返祖赤霞' });
      default:
        throw new Error(`unexpected request ${request.path}`);
    }
  });
  await app.mount({ responseRouter: router });

  const dispatch = async (text: string) => {
    const run = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(run.errors, []);
    assert.equal(run.messages.length, 1);
    return run.messages[0];
  };

  const detail = await dispatch('/灵宠详情 15');
  assert.ok(detail.commands.some(command => command.trimEnd() === '/灵宠命名 15'));
  const preview = await dispatch('/灵宠命名 15 赤霞');
  assert.match(preview.text, /返祖赤纹狐 → 返祖赤霞/);
  assert.match(preview.text, /费用：免费/);
  assert.ok(preview.commands.includes(`/取消灵宠预览 ${reference}`));
  assert.deepEqual(requests[1].body.arguments, { petId: 15, name: '赤霞' });

  const command = `/确认灵宠命名 ${reference}`;
  assert.ok(preview.commands.includes(command) && [...command].length <= 80);
  assert.ok(preview.commands.every(button => !button.includes('赤霞')));
  assert.match((await dispatch(`${command}坏参数样例`)).text, /确认编号无效/);
  assert.equal(requests.length, 2);

  const receipt = await dispatch(command);
  assert.match(receipt.text, /返祖赤霞 #15/);
  assert.ok(receipt.commands.includes('/灵宠详情 15'));
  assert.deepEqual(requests[2].body.arguments, { confirmationRef: reference });
});
