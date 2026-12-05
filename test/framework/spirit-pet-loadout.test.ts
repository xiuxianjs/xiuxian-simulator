import { record } from '../../src/api/schemas/ranking-values';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('QQ 灵宠配装支持空槽直装、移装预览和按槽位解除', async t => {
  const reference = `r1_${'z'.repeat(13)}_sl_${'a'.repeat(13)}_${'f'.repeat(24)}`;
  const weapon = { slot: 'equipment:1', slotName: '武器', kind: 'equipment', assetId: 91, name: '青锋', requiredRealm: '筑基初期', active: true };
  const battle = { slot: 'battle', slotName: '战技', kind: 'skill_book', assetId: 71, name: '裂石斩', requiredRealm: '金丹初期', active: true };
  const preview = { entry: battle, fromPlayer: true, replacesId: 51, replacesName: '原战技', confirmationRef: reference };
  const { app, requests } = await gameFixture(t, request => {
    const operation = request.path.split('/').at(-1);
    switch (operation) {
      case 'spirit-pet.pasture':
        return businessEnvelope(request.bid, { level: 1, capacity: 4, occupied: 1 });
      case 'spirit-pet.loadout-overview':
        return businessEnvelope(request.bid, {
          petId: 15, petName: '赤纹狐', petRealm: '筑基初期', canFight: true, entries: [{ ...battle, active: false }],
          sets: [{ id: 3, name: '青羽', count: 1, effects: [{ active: false, effect: { pieces: 2, hp: 30 } }] }]
        });
      case 'spirit-pet.loadout-candidates':
        return businessEnvelope(request.bid, {
          total: 1, page: 1, pages: 1, items: [record(request.body.arguments).kind === 'equipment'
            ? { ...weapon, selectable: true, fromPlayer: false }
            : { ...battle, selectable: true, fromPlayer: true }]
        });
      case 'spirit-pet.loadout-begin':
        return businessEnvelope(request.bid, { loadout: record(request.body.arguments).kind === 'equipment' ? { entry: weapon, fromPlayer: false } : preview });
      case 'spirit-pet.loadout-confirm':
        return businessEnvelope(request.bid, { loadout: { entry: battle, fromPlayer: true } });
      case 'spirit-pet.loadout-clear':
        return businessEnvelope(request.bid, { loadout: { entry: { slot: 'equipment:1' }, replacesId: 91 } });
      default:
        throw new Error(`unexpected operation ${operation}`);
    }
  });
  await app.mount({ responseRouter: router });

  const dispatch = async (text: string) => {
    const run = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(run.errors, []);
    assert.equal(run.messages.length, 1);
    const reply = run.messages[0];

    assert.equal(run.actions[reply.actionIndex].results?.[0].code, ResultCode.Ok);
    return reply;
  };
  const pasture = await dispatch('/灵宠牧场');
  const entry = pasture.commands.find(command => command === '/灵宠配装');
  assert.ok(entry);
  const panel = await dispatch(entry);
  assert.match(panel.text, /赤纹狐 #15/);
  assert.match(panel.text, /战技 · 暂未生效/);
  assert.match(panel.text, /青羽 · 1 件生效/);
  assert.match(panel.text, /2件.*未激活/);
  const gear = panel.commands.find(command => command === '/灵宠选装 装备');
  const skills = panel.commands.find(command => command === '/灵宠选装 功法');
  assert.ok(gear && skills);
  const weaponPicker = await dispatch(gear);
  const equip = weaponPicker.commands.find(command => command === '/配置灵宠装备 装备 91');
  assert.ok(equip);
  const equipped = await dispatch(equip);
  assert.match(equipped.text, /青锋 #91 已配置到武器/);
  const remove = equipped.commands.find(command => command === '/解除灵宠配置 equipment:1 91');
  assert.ok(remove);
  assert.match((await dispatch(remove)).text, /资产 #91 已从该槽位解除/);
  assert.deepEqual(requests.find(request => request.path.endsWith('spirit-pet.loadout-clear'))?.body.arguments, { slot: 'equipment:1', assetId: 91 });

  const skillPicker = await dispatch(skills);
  const move = skillPicker.commands.find(command => command === '/配置灵宠装备 功法 71');
  assert.ok(move);
  const quote = await dispatch(move);
  assert.match(quote.text, /主角：战技会空出/);
  assert.match(quote.text, /会解除原战技 #51/);
  const confirm = quote.commands.find(command => command === `/确认灵宠配装 ${reference}`);
  assert.ok(confirm && [...confirm].length <= 80);
  assert.match((await dispatch(confirm.slice(0, -1))).text, /确认编号无效/);
  assert.equal(requests.filter(request => request.path.endsWith('spirit-pet.loadout-confirm')).length, 0);
  assert.match((await dispatch(confirm)).text, /裂石斩 #71 已配置/);
  assert.deepEqual(requests.find(request => request.path.endsWith('spirit-pet.loadout-confirm'))?.body.arguments, { confirmationRef: reference });
});
