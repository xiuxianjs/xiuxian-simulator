import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { record } from '../../src/api/schemas/ranking-values';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('从 QQ 牧场详情进入返祖预览，完整凭据到达确认接口，499 玩耍一次达羁绊', async t => {
  const reference = `r1_${'z'.repeat(13)}_sp_${'a'.repeat(13)}_${'f'.repeat(24)}`;
  const gain = { life: 65, physicalAttack: 52, magicAttack: 52, physicalDefense: 6, magicDefense: 6, speed: 2 };
  const pet = {
    statBreakdown: {
      talent: { primary: 'magicAttack', secondary: 'life', primaryPercent: 7, secondaryPercent: 4, generalPercent: 2 },
      realmBase: { life: 2000, physicalAttack: 500, magicAttack: 500, physicalDefense: 250, magicDefense: 250, speed: 30 },
      natural: { life: 80, physicalAttack: 10, magicAttack: 35, physicalDefense: 5, magicDefense: 5, speed: 0 },
      bloodline: { life: 455, physicalAttack: 367, magicAttack: 367, physicalDefense: 43, magicDefense: 43, speed: 14 },
      enhancement: { life: 130, physicalAttack: 105, magicAttack: 105, physicalDefense: 12, magicDefense: 12, speed: 4 }
    },
    id: 15, displayName: '赤纹狐', state: 'pasture', realmName: '筑基初期',
    remainingSeconds: 90000, bloodline: 3, rank: 0, affection: 499, relation: '默契',
    canPlay: true, canMove: true, growth: 'rebirth', cultivationGainPercent: 120, inbornBloodlinePercent: 35, bloodlineRefinement: 2
  };
  const { app, requests } = await gameFixture(t, request => {
    const operation = request.path.split('/').at(-1);
    switch (operation) {
      case 'spirit-pet.pasture':
        return businessEnvelope(request.bid, { level: 1, capacity: 4, occupied: 1, petCareCapacity: 4, pets: [pet] });
      case 'spirit-pet.detail':
        return businessEnvelope(request.bid, pet);
      case 'spirit-pet.growth-preview':
        return businessEnvelope(request.bid, {
          confirmationRef: reference, petId: 15, displayName: '赤纹狐', kind: 'rebirth', bloodline: 3, refinement: 2, nextRefinement: 3, successPercent: 55, attempt: 1, guaranteedAttempt: 4,
          effect: '提升血脉强化一级', statGain: gain,
          cost: { materials: [{ itemId: 901, quantity: 12 }], spiritStones: 0 },
          materialNames: { 901: '血脉精华' }
        });
      case 'spirit-pet.growth-confirm':
        return businessEnvelope(request.bid, { pet: { id: 15, bloodline: 3 }, enhancement: { succeeded: true, level: 3, failureCount: 0 }, growth: { kind: 'rebirth', bloodline: 3, refinement: 2, nextRefinement: 3, effect: '提升血脉强化一级', statGain: gain, cost: { materials: [{ itemId: 901, quantity: 12 }], spiritStones: 0 }, materialNames: { 901: '血脉精华' } } });
      case 'spirit-pet.play':
        return businessEnvelope(request.bid, { play: { affection: 500, added: 1, stage: '羁绊' } });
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

  const pasture = await dispatch('/灵宠山');
  assert.match(pasture.text, /赤纹狐.*#15/);
  assert.match(pasture.text, /未出战灵宠可照看 4 块灵田/);
  assert.ok(pasture.commands.includes('/我的灵宠'));
  const detailCommand = pasture.commands.find(command => command === '/灵宠详情 15');
  assert.ok(detailCommand);
  const detail = await dispatch(detailCommand);
  assert.match(detail.text, /499\/500.*默契/);
  assert.match(detail.text, /1 天 1 小时/);
  assert.match(detail.text, /先天血脉：珍[\s\S]+强化等级：\+2[\s\S]+喂养和吞噬修为 \+20%/);
  assert.doesNotMatch(detail.text, /自身属性来源|主偏|境界基础|天生加成|先天血脉加成|血脉强化加成/);
  const rebirth = detail.commands.find(command => command === '/灵宠强化血脉 15');
  const play = detail.commands.find(command => command === '/灵宠玩耍 15');
  assert.ok(rebirth && play);
  const preview = await dispatch(rebirth);
  assert.match(preview.text, /先天血脉：珍[\s\S]+强化等级：\+2 → \+3[\s\S]+成功率：55% · 本档第 1 次，最迟第 4 次成功/);
  assert.match(preview.text, /消耗：血脉精华 ×12/);
  assert.doesNotMatch(preview.text, /⚠️ 消耗|代价/);
  assert.match(preview.text, /提升收益（配装前）：生命 \+65 · 物攻 \+52/);
  assert.match(preview.text, /失败仍消耗本次精华，强化等级保留，累计保底。/);
  assert.doesNotMatch(preview.text, /灵石 ×/);
  const confirm = preview.commands.find(command => command.startsWith('/确认灵宠进阶 '));
  assert.equal(confirm, `/确认灵宠进阶 ${reference}`);
  assert.ok(confirm && [...confirm].length <= 80);
  assert.match((await dispatch(confirm.slice(0, -1))).text, /确认编号无效/);
  assert.equal(requests.length, 3);
  assert.match((await dispatch(confirm)).text, /先天血脉：珍[\s\S]+强化等级：\+3/);
  assert.match((await dispatch(confirm)).text, /先天血脉：珍[\s\S]+强化等级：\+3/);
  assert.deepEqual(requests[3].body.arguments, { confirmationRef: reference });
  assert.deepEqual(requests[4].body.arguments, { confirmationRef: reference });
  assert.match((await dispatch(play)).text, /500\/500（\+1）.*羁绊/);
  assert.deepEqual(requests[5].body.arguments, { petId: 15 });
  assert.equal((await dispatch('/灵宠返祖 15')).text, preview.text);
});

test('持有详情打开待加入列表并保留目标，选择后加入灵宠山', async t => {
  const pet = {
    id: 19, displayName: '赤纹狐', state: 'storage', realmName: '筑基初期',
    remainingSeconds: 55, bloodline: 1, rank: 0, affection: 0, relation: '陌生',
    canPlay: true, canMove: true, growth: 'rebirth', cultivationGainPercent: 110
  };
  let hideFocus = false;
  const { app, requests } = await gameFixture(t, request => {
    const operation = request.path.split('/').at(-1);
    switch (operation) {
      case 'spirit-pet.collection':
        return businessEnvelope(request.bid, { page: 2, pages: 2, total: 9, pets: [pet] });
      case 'spirit-pet.pasture':
        return businessEnvelope(request.bid, { level: 1, capacity: 4, occupied: 2, pets: [] });
      case 'spirit-pet.storage':
        return businessEnvelope(request.bid, hideFocus
          ? { page: 1, pages: 1, total: 0, pets: [], capacity: 4, occupied: 2, hasVacancy: true, focusMissing: true }
          : { page: 1, pages: 2, total: 9, pets: [pet], capacity: 4, occupied: 2, hasVacancy: true });
      case 'spirit-pet.select':
      case 'spirit-pet.training-options':
        return businessEnvelope(request.bid, undefined, [{
          title: '灵宠操作', heading: '', text: '这只灵宠尚未入山', advice: [],
          buttons: [{ label: '查看待加入灵宠', command: '/灵宠山 新增 灵宠 19' }]
        }]);
      case 'spirit-pet.detail':
        return businessEnvelope(request.bid, pet);
      case 'spirit-pet.move':
        return businessEnvelope(request.bid, { pet: { id: 19, state: 'pasture' }, pasture: { pets: [pet] } });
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

  const collection = await dispatch('/我的灵宠 2');
  assert.deepEqual(requests[0].body.arguments, { state: '', page: 2 });
  assert.match(collection.text, /状态：未入山[\s\S]+55 秒/);
  assert.doesNotMatch(collection.text, /储物袋/);
  assert.ok(!collection.commands.some(command => command.includes('未入山')));
  const detailCommand = collection.commands.find(command => command === '/灵宠详情 19 持有 全部 2');
  assert.ok(detailCommand);
  const detail = await dispatch(detailCommand);
  assert.ok(!detail.commands.includes('/灵宠出战 19'));
  const pendingLink = detail.commands.find(command => command === '/灵宠山 新增 灵宠 19');
  assert.ok(pendingLink);
  assert.ok(!detail.commands.some(command => command.startsWith('/交易上架')));
  const pending = await dispatch(pendingLink);
  assert.match(pending.text, /待加入灵宠[\s\S]+赤纹狐 #19[\s\S]+本次查看的灵宠/);
  assert.deepEqual(requests[2].body.arguments, { page: 1, focusPetId: 19 });
  assert.ok(pending.commands.includes('/灵宠山 新增 灵宠 19 2'));
  const move = pending.commands.find(command => command === '/灵宠迁移 19 入住');
  assert.ok(move);
  const receipt = await dispatch(move);
  assert.deepEqual(requests[3].body.arguments, { petId: 19, intoPasture: true });
  assert.match(receipt.text, /灵宠：赤纹狐 #19/);
  assert.ok(receipt.commands.includes('/灵宠山'));
  const mountain = await dispatch('/灵宠山');
  assert.ok(mountain.commands.includes('/灵宠山 新增'));
  assert.ok(!mountain.commands.includes('/灵宠山 替换'));
  assert.match((await dispatch('/灵宠山 新增')).text, /待加入灵宠/);
  for (const command of ['/灵宠出战 19', '/灵宠培养 19']) {
    const blocked = await dispatch(command);
    const back = blocked.commands.find(button => button === pendingLink);
    assert.ok(back);
    assert.match((await dispatch(back)).text, /本次查看的灵宠/);
    assert.deepEqual(requests.at(-1)?.body.arguments, { page: 1, focusPetId: 19 });
  }
  hideFocus = true;
  const empty = await dispatch(pendingLink);
  assert.match(empty.text, /已不在待加入列表[\s\S]+暂无可加入的灵宠/);
  assert.ok(empty.commands.includes('/灵宠山'));
  assert.ok(!empty.commands.some(command => command.endsWith('入住')));

});

test('所有首发档位在真实 QQ 处理器展示服务器预览和实际扣料回执', async t => {
  const reference = `r1_${'z'.repeat(13)}_sp_${'a'.repeat(13)}_${'f'.repeat(24)}`;
  const steps = [
    { quantity: 2, successPercent: 100, guaranteedAttempt: 1 },
    { quantity: 6, successPercent: 90, guaranteedAttempt: 2 },
    { quantity: 10, successPercent: 80, guaranteedAttempt: 3 },
    { quantity: 14, successPercent: 65, guaranteedAttempt: 4 },
    { quantity: 22, successPercent: 60, guaranteedAttempt: 4 },
    { quantity: 30, successPercent: 50, guaranteedAttempt: 4 },
    { quantity: 40, successPercent: 35, guaranteedAttempt: 5 },
    { quantity: 48, successPercent: 30, guaranteedAttempt: 6 }
  ] as const;
  const names = { 901: '血脉精华', 90: '凝气果' } as const;
  const life = { beforeSeconds: 450000, afterSeconds: 1054800, addedDays: 7 };
  let quote: Record<string, unknown> = {};
  const resultPet = { id: 15, bloodline: 5 };
  let displayedRefinement = 2;
  let enhancement: { succeeded: boolean; level: number; failureCount: number; attemptsUntilGuarantee?: number } | undefined;
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.detail':
        return businessEnvelope(request.bid, {
          id: 15, displayName: '赤纹狐', state: 'storage', remainingSeconds: 450000, bloodline: 5,
          rank: 2, bloodlineRefinement: displayedRefinement, bloodlineRefinementCap: 8, inbornBloodlinePercent: 85,
          growth: displayedRefinement < 8 ? 'rebirth' : undefined, cultivationGainPercent: 100,
          affection: 0, relation: '陌生', canExtendLife: true
        });
      case 'spirit-pet.growth-preview':
        if (record(request.body.arguments).kind === 'ascend') {
          return businessEnvelope(request.bid, undefined, [{
            title: '灵宠血脉强化', heading: '', text: '神阶已停止升级。旧进度已计入强化等级，可在灵宠详情查看。',
            buttons: [{ label: '返回灵宠', command: '/灵宠详情 15' }], advice: []
          }]);
        }
        return businessEnvelope(request.bid, { ...quote, confirmationRef: reference });
      case 'spirit-pet.growth-confirm':
        return businessEnvelope(request.bid, { pet: resultPet, growth: quote, ...(enhancement ? { enhancement } : {}) });
      default:
        throw new Error(`unexpected operation ${request.path}`);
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

  const detail = await dispatch('/灵宠详情 15');
  assert.ok(detail.commands.includes('/灵宠延寿 15'));
  assert.match(detail.text, /先天血脉：神[\s\S]+强化等级：\+2 \/ \+8/);
  assert.doesNotMatch(detail.text, /神阶|取得境界参考属性/);
  for (const [level, { quantity, successPercent, guaranteedAttempt }] of steps.entries()) {
    quote = { petId: 15, displayName: '赤纹狐', kind: 'rebirth', bloodline: 5, refinement: level, nextRefinement: level + 1,
      effect: '自身境界基础生命 +3.25%', successPercent, attempt: 1, guaranteedAttempt,
      cost: { materials: [{ itemId: 901, quantity }], spiritStones: 0 }, materialNames: names };
    enhancement = { succeeded: false, level, failureCount: 1, attemptsUntilGuarantee: guaranteedAttempt - 1 };
    const preview = await dispatch('/灵宠强化血脉 15');
    const command = `/确认灵宠进阶 ${reference}`;
    assert.ok(preview.commands.includes(command) && [...command].length <= 80);
    assert.ok(preview.commands.includes(`/取消灵宠预览 ${reference}`));
    assert.match(preview.text, new RegExp(`血脉精华 ×${quantity}`));
    if (level > 0) {
      const receipt = await dispatch(command);
      assert.match(receipt.text, /血脉强化未成功[\s\S]+先天血脉：神[\s\S]+保底进度：已失败 1 次/);
      assert.ok(receipt.text.includes(`强化等级：+${level}`));
      assert.match(receipt.text, new RegExp(`消耗：血脉精华 ×${quantity}`));
      assert.ok(receipt.commands.includes('/灵宠强化血脉 15'));
      assert.ok(receipt.text.includes(`再试最多 ${guaranteedAttempt - 1} 次必成`));
    }
    enhancement = { succeeded: true, level: level + 1, failureCount: 0 };
    assert.ok((await dispatch(command)).text.includes(`强化等级：+${level + 1}`));
  }
  displayedRefinement = 8;
  const maxed = await dispatch('/灵宠详情 15');
  assert.ok(maxed.text.includes('强化等级：+8 / +8'));
  assert.ok(!maxed.commands.includes('/灵宠强化血脉 15'));
  enhancement = undefined;
  quote = { petId: 15, displayName: '赤纹狐', kind: 'extend-life', life,
    cost: { materials: [{ itemId: 90, quantity: 3 }], spiritStones: 400 }, materialNames: names };
  const longevity = await dispatch('/灵宠延寿 15');
  assert.match(longevity.text, /5 天 5 小时 → 12 天 5 小时/);
  const lifeCommand = `/确认灵宠延寿 ${reference}`;
  assert.ok(longevity.commands.includes(lifeCommand));
  assert.match((await dispatch(lifeCommand)).text, /消耗：凝气果 ×3 · 灵石 ×400/);
  assert.deepEqual(requests.at(-1)?.body.arguments, { confirmationRef: reference });
});
