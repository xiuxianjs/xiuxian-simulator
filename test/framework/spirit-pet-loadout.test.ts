import { record } from '../../src/api/schemas/ranking-values';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('QQ 灵宠配装只佩戴空闲装备，保留功法移装预览和按槽位解除', async t => {
  const reference = `r1_${'z'.repeat(13)}_sl_${'a'.repeat(13)}_${'f'.repeat(24)}`;
  const oldEquipmentReference = reference.replace(/f$/, 'e');
  const weapon = { slot: 'equipment:1', slotName: '武器', kind: 'equipment', assetId: 91, name: '青锋', requiredRealm: '筑基初期', active: true };
  const battle = { slot: 'battle', slotName: '战技', kind: 'skill_book', assetId: 71, name: '裂石斩', requiredRealm: '金丹初期', active: true };
  const preview = { entry: battle, fromPlayer: true, replacesId: 51, replacesName: '原战技', confirmationRef: reference };
  let selected = false;
  let hasPets = false;
  let selectionBlockReason = '';
  const pet = { id: 15, displayName: '赤纹狐', state: 'pasture', realmName: '筑基初期', remainingSeconds: 600, bloodline: 1, rank: 0, affection: 0, relation: '陌生', canMove: true };
  const unqualified = { ...pet, id: 16, displayName: '金甲鹿', realmName: '金丹初期', battleBlockReason: '灵宠境界高于主角' };
  const { app, requests } = await gameFixture(t, request => {
    const operation = request.path.split('/').at(-1);
    const args = record(request.body.arguments);
    const equipmentInUse = () => businessEnvelope(request.bid, undefined, [{
      title: '装备正在使用', heading: '', text: '烈阳斧 #13749 正由主角佩戴。请从空闲装备中重新选择。',
      buttons: [{ label: '返回选装', command: '/灵宠选装 装备' }], advice: []
    }]);
    switch (operation) {
      case 'spirit-pet.pasture':
        return businessEnvelope(request.bid, {
          level: 1, capacity: 4, occupied: hasPets ? 2 : 0,
          ...(selected ? { selectedPetId: 15, selectedActive: !selectionBlockReason, selectionBlockReason } : {}),
          pets: hasPets ? [{ ...pet, power: 12650, canSelect: !selected }, { ...unqualified, power: 23500 }] : []
        });
      case 'spirit-pet.detail':
        return businessEnvelope(request.bid, record(request.body.arguments).petId === unqualified.id ? unqualified : { ...pet, canSelect: !selected, selectedForBattle: selected });
      case 'spirit-pet.loadout-overview':
        if (record(request.body.arguments).panel === true) {
          if (!selected) return businessEnvelope(request.bid, {});

          if (selectionBlockReason) {
            return businessEnvelope(request.bid, { petId: 15, petName: '赤纹狐', petRealm: '筑基初期', remainingSeconds: 600,
              blockReason: '正在其他战斗中', selectionBlockReason });
          }

          return businessEnvelope(request.bid, {
            remainingSeconds: 600,
            petId: 15, petName: '赤纹狐', petRealm: '筑基初期', life: 182, speed: 10,
            physicalAttack: 20, magicAttack: 30, physicalDefense: 40, magicDefense: 50, battleSkill: '裂石斩',
            statBreakdown: { realmBase: { life: 150 }, natural: { life: 2 }, bloodline: { life: 20 }, enhancement: { life: 10 } }
          });
        }

        return businessEnvelope(request.bid, {
          petId: 15, petName: '赤纹狐', petRealm: '筑基初期', canFight: true, entries: [{ ...battle, active: false }, { ...weapon, slot: 'soul_artifact', slotName: '本命物', name: '旧灵宠本命物' }],
          sets: [{ id: 3, name: '青羽', count: 1, effects: [{ active: false, effect: { pieces: 2, hp: 30 } }] }]
        });
      case 'spirit-pet.loadout-candidates':
        return businessEnvelope(request.bid, {
          total: 1, page: 1, pages: 1, items: [record(request.body.arguments).kind === 'equipment'
            ? { ...weapon, selectable: true, fromPlayer: false }
            : { ...battle, selectable: true, fromPlayer: true }]
        });
      case 'spirit-pet.loadout-begin':
        if (args.kind === 'equipment' && args.assetId === 13749) return equipmentInUse();
        return businessEnvelope(request.bid, { loadout: args.kind === 'equipment' ? { entry: weapon, fromPlayer: false } : preview });
      case 'spirit-pet.loadout-confirm':
        if (args.confirmationRef === oldEquipmentReference) return equipmentInUse();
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
  const empty = await dispatch('/战宠');
  assert.match(empty.text, /未指定出战灵宠/);
  assert.ok(empty.commands.includes('/灵宠配装'));
  const emptyPanel = await dispatch('/灵宠面板');
  assert.equal(empty.text, emptyPanel.text);
  assert.match(emptyPanel.text, /未指定出战灵宠/);
  assert.ok(emptyPanel.commands.includes('/选择战宠'));
  const emptyChoices = await dispatch('/选择战宠');
  assert.ok(emptyChoices.commands.includes('/灵宠山 新增'));
  hasPets = true;
  const pasture = await dispatch('/灵宠山');
  for (const command of ['/秘境灵宠事件', '/秘境列表', '/查看秘境', '/万灵图', '/灵宠出战 15', '/灵宠配装']) {
    assert.ok(!pasture.commands.includes(command), command);
  }
  assert.ok(pasture.commands.includes('/灵宠面板'));
  const choice = await dispatch('/选择战宠');
  for (const reply of [pasture, choice]) {
    assert.doesNotMatch(reply.text, /先天血脉/);
    assert.match(reply.text, /境界：筑基初期 · 凡[\s\S]*预计战力：12,650/);
    assert.match(reply.text, /金甲鹿 #16[\s\S]*预计战力：23,500/);
  }
  assert.match(choice.text, /金甲鹿 #16[\s\S]*暂不可出战[\s\S]*灵宠境界高于主角/);
  assert.ok(choice.commands.includes('/灵宠出战 15'));
  assert.ok(!choice.commands.includes('/灵宠出战 16'));
  assert.ok(!choice.commands.includes('/灵宠山 新增'));
  const wrongRealm = await dispatch('/灵宠详情 16');
  assert.match(wrongRealm.text, /灵宠境界高于主角/);
  assert.ok(!wrongRealm.commands.includes('/灵宠出战 16'));

  selected = true;
  for (const command of ['/灵宠山', '/选择战宠']) {
    const active = await dispatch(command);
    assert.match(active.text, /战力：12,650/);
    assert.doesNotMatch(active.text, /预计战力：12,650/);
    assert.match(active.text, /预计战力：23,500/);
  }
  const battlePanel = await dispatch('/灵宠面板');
  assert.match(battlePanel.text, /灵宠面板[\s\S]*出战中/);
  assert.equal((await dispatch('/战宠')).text, battlePanel.text);
  assert.equal((await dispatch('/战宠面板')).text, battlePanel.text);
  assert.match(battlePanel.text, /生命上限：182[\s\S]*物攻 20 · 法攻 30[\s\S]*物防 40 · 法防 50[\s\S]*战技：裂石斩/);
  assert.doesNotMatch(battlePanel.text, /境界基础|血脉强化加成|未配置/);
  assert.ok(battlePanel.commands.includes('/灵宠面板 明细'));
  const breakdown = await dispatch('/灵宠面板 明细');
  assert.match(breakdown.text, /灵宠属性明细（配装前）[\s\S]+境界基础：生命 150[\s\S]+血脉强化加成：生命 \+10/);
  assert.ok(breakdown.commands.includes('/灵宠面板'));
  assert.ok(battlePanel.commands.includes('/灵宠出战 取消'));
  assert.ok(battlePanel.commands.includes('/灵宠详情 15 战宠'));
  const detail = await dispatch('/灵宠详情 15 战宠');
  assert.match(detail.text, /状态：已入山 · 出战中/);
  assert.ok(detail.commands.includes('/灵宠面板'));
  assert.ok(!detail.commands.includes('/灵宠出战 15'));
  selectionBlockReason = '当前战宠正在战斗，结算后可更换或取消出战';
  const locked = await dispatch('/灵宠面板');
  assert.match(locked.text, /当前战宠正在战斗/);
  assert.ok(!locked.commands.includes('/灵宠出战 取消'));
  const lockedChoices = await dispatch('/选择战宠');
  assert.ok(!lockedChoices.commands.some(command => command.startsWith('/灵宠出战 ')));
  selectionBlockReason = '';
  const entry = battlePanel.commands.find(command => command === '/灵宠配装');
  assert.ok(entry);
  const panel = await dispatch(entry);
  assert.match(panel.text, /赤纹狐 #15/);
  assert.ok(panel.commands.includes('/灵宠面板'));
  assert.ok(!panel.commands.includes('/灵宠山'));
  assert.doesNotMatch(panel.text, /本命物/);
  assert.ok(panel.commands.every(command => !/本命物|soul_artifact/.test(command)));
  const requestsBeforeRetiredCommand = requests.length;
  const retired = await dispatch('/灵宠选装 本命物');
  assert.match(retired.text, /选择装备或功法/);
  assert.ok(retired.commands.includes('/灵宠配装'));
  assert.equal(requests.length, requestsBeforeRetiredCommand);
  assert.match(panel.text, /战技 · 暂未生效/);
  assert.match(panel.text, /青羽 · 1 件生效/);
  assert.match(panel.text, /2件.*未激活/);
  const gear = panel.commands.find(command => command === '/灵宠选装 装备');
  const skills = panel.commands.find(command => command === '/灵宠选装 功法');
  assert.ok(gear && skills);
  const weaponPicker = await dispatch(gear);
  assert.match(weaponPicker.text, /境界要求：筑基初期/);
  assert.match(weaponPicker.text, /佩戴/);
  assert.doesNotMatch(weaponPicker.text, /主角使用中|烈阳斧/);
  const equip = weaponPicker.commands.find(command => command === '/配置灵宠装备 装备 91');
  assert.ok(equip);
  const equipped = await dispatch(equip);
  assert.match(equipped.text, /青锋 #91 已配置到武器/);
  const remove = equipped.commands.find(command => command === '/解除灵宠配置 equipment:1 91');
  assert.ok(remove);
  assert.match((await dispatch(remove)).text, /已解除出战位配置 #91/);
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
  for (const command of ['/配置灵宠装备 装备 13749', `/确认灵宠配装 ${oldEquipmentReference}`]) {
    const refusal = await dispatch(command);
    assert.match(refusal.text, /装备正在使用[\s\S]*烈阳斧 #13749 正由主角佩戴/);
    assert.doesNotMatch(refusal.text, /代价|会空出|确认移装/);
    assert.deepEqual(refusal.commands, ['/灵宠选装 装备']);
  }
});

test('QQ 灵宠配装新旧服务端翻页、套装与选装气泡一致', async t => {
  let legacy = true;
  const entries = Array.from({ length: 7 }, (_, i) => ({
    assetId: 100 + i, slot: `equipment:${i + 1}`, slotName: `部位${i + 1}`, kind: 'equipment',
    name: `青羽${i + 1}`, requiredRealm: '筑基', active: i !== 4
  }));
  const { app, requests } = await gameFixture(t, request => {
    const page = Math.min(2, Number(request.petLoadoutPage?.split('/')[1] ?? 1));
    if (request.path.endsWith('spirit-pet.loadout-candidates')) {
      const item = { ...entries[0], selectable: false };
      return businessEnvelope(request.bid, { total: 1, page: 1, pages: 1, items: [legacy ? { ...item, fromPlayer: false } : { ...item, active: undefined, kind: undefined }] });
    }
    const sets = [{ id: 3, name: '青羽', count: 6, effects: [{ active: true, effect: { pieces: 4, hp: 30, critRate: 1.25, ...(legacy ? { speed: 0, id: 1 } : {}) } }] }];
    const visible = entries.slice((page - 1) * 5, page * 5).map(row => ({ ...row, kind: undefined }));
    return businessEnvelope(request.bid, { petId: 15, petName: '赤纹狐', petRealm: '筑基', canFight: true, sets,
      ...(legacy ? { entries } : { page, pages: 2, total: 7, entries: visible }) });
  });
  await app.mount({ responseRouter: router });
  const send = async (text: string) => {
    const run = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(run.errors, []);
    assert.equal(run.messages.length, 1);
    const reply = run.messages[0];
    assert.equal(run.actions[reply.actionIndex].results?.[0].code, ResultCode.Ok);
    return reply;
  };
  for (const command of ['/灵宠配装', '/灵宠配装 2', '/灵宠配装 99', '/灵宠选装 装备']) {
    legacy = true;
    const before = await send(command);
    legacy = false;
    const after = await send(command);
    assert.deepEqual(after.nodes, before.nodes);
    assert.deepEqual(after.commands, before.commands);
    const req = requests.at(-1)!;
    const picker = command.includes('选装');
    assert.equal(req.petLoadoutPage, `v1/${picker ? 1 : command.split(' ')[1] ?? 1}`);
    assert.deepEqual(req.body.arguments, picker ? { kind: 'equipment', page: 1 } : {});
    if (command.endsWith(' 2')) {
      assert.ok(after.commands.includes('/解除灵宠配置 equipment:7 106'));
      assert.doesNotMatch(after.text, /青羽1/);
      assert.match(after.text, /青羽 · 6 件生效/);
    }
  }
});

test('灵宠山使用精简首页，战宠筛选跨页保留当前出战且不重复切页', async t => {
  const pet = { id: 6, displayName: '墨羽', bloodline: 2, realmName: '筑基初期', power: 1234 };
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, request.pasture === 'v1/home'
    ? { level: 2, capacity: 6, occupied: 1, pets: [{ ...pet, remainingSeconds: 7200 }], canExpand: true }
    : { page: 2, pages: 2, total: 5, selectedPetId: 1, selectedName: '白鹿', pets: [{ ...pet, canSelect: true }] }));

  await app.mount({ responseRouter: router });
  const dispatch = async (text: string) => {
    const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));

    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    return result.messages[0];
  };
  const home = await dispatch('/灵宠山');

  assert.ok(home.commands.includes('/扩建灵宠山'));
  assert.ok(home.commands.includes('/灵宠详情 6'));
  const choice = await dispatch('/选择战宠 比试 灵 2');

  assert.match(choice.text, /当前出战：白鹿 #1[\s\S]*墨羽 #6/);
  assert.ok(choice.commands.includes('/灵宠出战 6 比试'));
  assert.ok(choice.commands.includes('/选择战宠 比试 灵 1'));
  assert.deepEqual(requests.map(r => r.pasture), ['v1/home', 'v1/2/2']);
  assert.deepEqual(requests.map(r => r.body.arguments), [{}, {}]);
});
