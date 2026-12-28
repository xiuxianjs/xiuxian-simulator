import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('满位入住提示可直接选择替换，确认展示实际移出与取消出战', async t => {
  const ref = `r1_${'z'.repeat(13)}_pr_${'a'.repeat(13)}_${'f'.repeat(24)}`;
  const incoming = { id: 15, name: '金甲鹿', remainingSeconds: 7201 };
  const outgoing = { id: 16, name: '赤纹狐', remainingSeconds: 90000, selected: true };
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.move':
        return businessEnvelope(request.bid, undefined, [{
          title: '灵宠山已满', heading: '', text: '状态：已占用 4 / 4 个饲养位',
          buttons: [
            { label: '选择替换', command: '/灵宠山 替换 灵宠 15' },
            { label: '扩建灵宠山', command: '/扩建灵宠山' },
            { label: '返回灵宠山', command: '/灵宠山' }
          ], advice: []
        }]);
      case 'spirit-pet.storage':
        return businessEnvelope(request.bid, { page: 1, pages: 1, total: 1, capacity: 4, occupied: 4, hasVacancy: false,
          pets: [{ id: incoming.id, displayName: incoming.name, realmName: '筑基初期', remainingSeconds: incoming.remainingSeconds, canMove: true }] });
      case 'spirit-pet.replacement-options':
        return businessEnvelope(request.bid, { incoming, pets: [outgoing], page: 1, pages: 1, total: 1, occupied: 4, capacity: 4, hasVacancy: false });
      case 'spirit-pet.replacement-preview':
        return businessEnvelope(request.bid, { incoming, outgoing, confirmationRef: ref });
      case 'spirit-pet.replacement-confirm':
        return businessEnvelope(request.bid, { replacement: { incoming, outgoing, movedOut: true, clearedSelection: true } });
      default:
        throw new Error(`unexpected operation ${request.path}`);
    }
  });
  await app.mount({ responseRouter: router });
  const dispatch = async (text: string) => {
    const run = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(run.errors, []);
    assert.equal(run.messages.length, 1);
    return run.messages[0];
  };

  const full = await dispatch('/灵宠迁移 15 入住');
  assert.match(full.text, /4 \/ 4 个饲养位/);
  assert.ok(full.commands.includes('/扩建灵宠山'));
  assert.ok(full.commands.includes('/灵宠山 替换 灵宠 15'));
  const pending = await dispatch('/灵宠山 替换 灵宠 15');
  assert.equal(requests[1].storagePage, 'v1');
  assert.deepEqual(requests[1].body.arguments, { page: 1, focusPetId: 15 });
  assert.equal(requests[0].storagePage, undefined);
  assert.match(pending.text, /待加入灵宠[\s\S]*饲养位已满[\s\S]*金甲鹿 #15/);
  const select = pending.commands.find(command => command === '/灵宠山替换 15');
  assert.ok(select);
  const candidates = await dispatch(select);
  assert.equal(requests[2].storagePage, 'v1');
  assert.deepEqual(requests[2].body.arguments, { petId: 15, page: 1 });
  assert.match(candidates.text, /赤纹狐[\s\S]*?当前已指定/);
  assert.ok(candidates.commands.includes('/预览灵宠山替换 15 16'));
  const preview = await dispatch('/预览灵宠山替换 15 16');
  assert.match(preview.text, /加入：金甲鹿 #15 · 剩余寿命 2 小时/);
  assert.match(preview.text, /移出：赤纹狐 #16 · 剩余寿命 1 天 1 小时/);
  assert.match(preview.text, /确认后解除原灵宠出战/);
  assert.deepEqual(requests[3].body.arguments, { incomingId: 15, outgoingId: 16 });

  const confirm = `/确认灵宠山替换 ${ref}`;
  assert.ok(preview.commands.includes(confirm) && [...confirm].length <= 80);
  assert.match((await dispatch(confirm.slice(0, -1))).text, /确认编号无效/);
  const receipt = await dispatch(confirm);
  assert.match(receipt.text, /金甲鹿 #15[\s\S]+赤纹狐 #16 · 已移出灵宠山/);
  assert.match(receipt.text, /配装保存在出战位/);
  assert.deepEqual(requests[4].body.arguments, { confirmationRef: ref });
  for (const [message, command] of [
    [candidates, '/牧场替换 15'],
    [preview, '/预览牧场替换 15 16'],
    [receipt, `/确认牧场替换 ${ref}`]
  ] as const) {
    const legacy = await dispatch(command);
    assert.equal(legacy.text, message.text);
    assert.deepEqual(legacy.commands, message.commands);
  }
  for (const message of [full, candidates, preview, receipt]) {
    assert.doesNotMatch(message.text, /牧场/);
    assert.ok(message.commands.every(command => !command.includes('牧场')));
    const keyboard = message.nodes.flatMap(node => node.type === 'ButtonGroup' || node.type === 'BT.group'
      ? node.value.map(row => row.value.map(button => button.options?.data)) : []);
    assert.deepEqual(keyboard, []);
  }
});
