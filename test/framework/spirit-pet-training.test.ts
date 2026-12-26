import { record } from '../../src/api/schemas/ranking-values';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('喂养方案可从实际喂养预览保存，并在另一只灵宠上重新报价', async t => {
  const initial = `r1_${'z'.repeat(13)}_st_${'a'.repeat(13)}_${'f'.repeat(24)}`;
  const fresh = `r1_1_st_z_${'b'.repeat(24)}`;
  const plan = { feeds: [{ itemId: 89, quantity: 9 }, { itemId: 93, quantity: 4 }], materialNames: { 89: '聚灵草', 93: '聚灵丹' } };
  const quote = {
    input: { kind: 'feed', petId: 15 }, petName: '赤纹狐', before: 590, after: 600, goal: 600, beyondGoal: 10,
    materialNames: { 89: '聚灵草' }, cost: { materials: [{ itemId: 89, quantity: 1 }], spiritStones: 0 }, confirmationRef: initial
  };
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.training-preview':
        return businessEnvelope(request.bid, quote);
      case 'spirit-pet.feed-plan-save':
      case 'spirit-pet.feed-plan':
        return businessEnvelope(request.bid, plan);
      case 'spirit-pet.feed-plan-preview':
        return businessEnvelope(request.bid, {
          ...quote, input: { kind: 'feed', petId: 16 }, petName: '碧鳞蟾', before: 430,
          materialNames: { 93: '聚灵丹' }, cost: { materials: [{ itemId: 93, quantity: 2 }], spiritStones: 0 }, confirmationRef: fresh
        });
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

  const preview = await dispatch('/灵宠喂养 15 89 9 93 4');
  const save = `/保存喂养方案 ${initial}`;
  assert.ok(preview.commands.includes(save) && [...save].length <= 80);
  assert.match(preview.text, /聚灵草 ×1/);
  const saved = await dispatch(save);
  assert.match(saved.text, /聚灵草 ×9[\s\S]*?聚灵丹 ×4/);
  assert.deepEqual(requests[1].body.arguments, { confirmationRef: initial });

  const stored = await dispatch('/喂养方案 16');
  assert.ok(stored.commands.includes('/按方案喂养 16'));
  const nextPreview = await dispatch('/按方案喂养 16');
  assert.match(nextPreview.text, /碧鳞蟾 #16[\s\S]*?聚灵丹 ×2/);
  assert.ok(nextPreview.commands.includes(`/确认灵宠培养 ${fresh}`));
  assert.deepEqual(requests[3].body.arguments, { petId: 16 });
});

test('从灵宠详情选材并确认喂养，突破预览显示暂缓出战条件', async t => {
  const reference = `r1_${'z'.repeat(13)}_st_${'a'.repeat(13)}_${'f'.repeat(24)}`;
  const feed = {
    input: { kind: 'feed', petId: 15 }, petName: '赤纹狐', before: 590, after: 600, goal: 600, beyondGoal: 150,
    materialNames: { 93: '聚灵丹' }, cost: { materials: [{ itemId: 93, quantity: 1 }], spiritStones: 0 }, confirmationRef: reference
  };
  const breakthrough = {
    input: { kind: 'breakthrough', petId: 15 }, petName: '赤纹狐', currentRealmName: '筑基初期', nextRealmName: '筑基中期',
    ownerRealmName: '筑基初期', canFightAfter: false, lifeDaysAdded: 2, cost: { materials: null, spiritStones: 0 }, confirmationRef: reference
  };
  let legacy = false;
  const material = {
    realmName: '筑基初期', cultivation: 25, goal: 600, bloodline: 3, refinement: 2, affection: 42,
    talent: { primary: 'life', primaryPercent: 15, secondary: 'speed', secondaryPercent: 10, generalPercent: 5 },
    coTalent: '灵佑', expiresAt: Math.floor(Date.now() / 1000) + 90030
  };
  const devour = {
    input: { kind: 'devour', petId: 15, materialPetId: 16 }, petName: '赤纹狐', materialPetName: '碧鳞蟾', before: 430, after: 580,
    goal: 600, devoursAfter: 1, material, cost: { materials: null, spiritStones: 0 }, confirmationRef: reference
  };
  const expand = {
    input: { kind: 'expand' }, before: 1, after: 2, capacityBefore: 4, capacityAfter: 6,
    cost: { materials: null, spiritStones: 4800 }, confirmationRef: reference
  };
  const { app, requests } = await gameFixture(t, request => {
    const op = request.path.split('/').at(-1);
    switch (op) {
      case 'spirit-pet.detail':
        return businessEnvelope(request.bid, {
          id: 15, displayName: '赤纹狐', state: 'pasture', realmName: '筑基初期', remainingSeconds: 86400, bloodline: 1, rank: 0,
          affection: 0, relation: '陌生', canMove: true, canTrain: true, cultivation: 590, goal: 600
        });
      case 'spirit-pet.training-options':
        if (record(request.body.arguments).kind === 'devour') {
          return businessEnvelope(request.bid, { page: 1, pages: 1, total: 1, name: '赤纹狐', before: 430, goal: 600, items: [
            { id: 16, name: '碧鳞蟾', gain: 150, ...(legacy ? { selected: true } : { material }) }
          ] });
        }
        return businessEnvelope(request.bid, { page: 1, pages: 1, total: 1, name: '赤纹狐', before: 590, goal: 600, items: [
          { id: 93, name: '聚灵丹', available: 2, gain: 160, previewQuantity: 1 }
        ] });
      case 'spirit-pet.training-preview':
        return businessEnvelope(request.bid, new Map<string, unknown>([
          ['feed', feed], ['breakthrough', breakthrough], ['devour', legacy ? { ...devour, material: undefined, clearsSelection: true } : devour], ['expand', expand]
        ]).get(String(record(request.body.arguments).kind)));
      case 'spirit-pet.training-confirm':
        return businessEnvelope(request.bid, { training: record(request.body.arguments).acknowledgeOverRealm ? breakthrough : feed });
      default:
        throw new Error(`unexpected operation ${op}`);
    }
  });
  await app.mount({ responseRouter: router });
  const dispatch = async (text: string) => {
    const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];

    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    return message;
  };
  const detail = await dispatch('/灵宠详情 15');
  const train = detail.commands.find(command => command === '/灵宠培养 15');
  assert.ok(train);
  const picker = await dispatch(train);
  assert.match(picker.text, /库存：2 · 单份修为 \+160/);
  assert.ok(picker.commands.includes('/灵宠培养 15 吞噬'));
  const feedCommand = picker.commands.find(command => command === '/灵宠喂养 15 93 1');
  assert.ok(feedCommand);
  const preview = await dispatch(feedCommand);
  assert.match(preview.text, /聚灵丹 ×1/);
  assert.match(preview.text, /超出本境界的修为：150/);
  assert.deepEqual(requests[2].body.arguments, { kind: 'feed', petId: 15, feeds: [{ itemId: 93, quantity: 1 }] });
  const confirm = preview.commands.find(command => command === `/确认灵宠培养 ${reference}`);
  assert.ok(confirm && [...confirm].length <= 80);
  assert.match((await dispatch(confirm.slice(0, -1))).text, /操作编号无效/);
  assert.equal(requests.length, 3);
  const fed = await dispatch(confirm);
  assert.match(fed.text, /590 → 600\/600（\+10）/);
  assert.match(fed.text, /消耗：聚灵丹 ×1/);
  const breakthroughPreview = await dispatch('/灵宠突破 15');
  assert.match(breakthroughPreview.text, /筑基初期 → 筑基中期/);
  assert.match(breakthroughPreview.text, /剩余寿命：\+2 天/);
  assert.match(breakthroughPreview.text, /突破后暂缓出战/);
  assert.match(breakthroughPreview.text, /达到筑基中期后可出战/);
  assert.ok(breakthroughPreview.commands.includes(`/取消灵宠预览 ${reference}`));
  assert.ok(!breakthroughPreview.commands.includes(`/确认灵宠培养 ${reference}`));
  const overRealmConfirm = `/确认灵宠培养 ${reference} 越境`;
  assert.ok(breakthroughPreview.commands.includes(overRealmConfirm) && [...overRealmConfirm].length <= 80);
  assert.match((await dispatch(overRealmConfirm)).text, /达到筑基中期后可出战/);
  assert.deepEqual(requests.at(-1)?.body.arguments, { confirmationRef: reference, acknowledgeOverRealm: true });
  const devourPicker = await dispatch('/灵宠培养 15 吞噬');
  const devourAction = devourPicker.commands.find(command => command === '/灵宠吞噬 15 16');
  assert.ok(devourAction);
  const devourPreview = await dispatch(devourAction);
  assert.match(devourPicker.text, /仅显示未入山/);
  assert.match(devourPreview.text, /保留灵宠：赤纹狐 #15/);
  assert.match(devourPreview.text, /吞噬后无法找回/);
  assert.ok(devourPreview.commands.includes('/灵宠详情 16'));
  for (const message of [devourPicker, devourPreview]) {
    assert.match(message.text, /筑基初期[\s\S]*25\/600[\s\S]*血脉：珍[\s\S]*强化等级：\+2[\s\S]*好感：42/);
    assert.match(message.text, /天生天赋：生命[\s\S]*共斗天赋：灵佑[\s\S]*剩余寿命：1 天/);
    assert.ok(message.commands.every(command => [...command].length <= 80 && !command.includes('解除出战')));
  }
  assert.match(devourPreview.text, /消耗灵宠：碧鳞蟾 #16/);
  assert.deepEqual(requests.at(-1)?.body.arguments, { kind: 'devour', petId: 15, materialPetId: 16 });
  legacy = true;
  const oldPicker = await dispatch('/灵宠培养 15 吞噬');
  const oldPreview = await dispatch('/灵宠吞噬 15 16 解除出战');
  assert.doesNotMatch(oldPicker.text, /碧鳞蟾/);
  assert.ok(!oldPicker.commands.some(command => command.startsWith('/灵宠吞噬')));
  assert.ok(!oldPreview.commands.some(command => command.startsWith('/确认灵宠培养')));
  const expansion = await dispatch('/扩建灵宠山');
  assert.match(expansion.text, /扩建灵宠山预览[\s\S]*饲养位：4 → 6/);
  assert.match(expansion.text, /灵石 ×4,800/);
  const legacyExpansion = await dispatch('/扩建牧场');
  assert.equal(legacyExpansion.text, expansion.text);
  assert.equal(legacyExpansion.commands.join('|'), expansion.commands.join('|'));
});
