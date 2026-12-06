import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { record } from '../../src/api/schemas/ranking-values';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('从 QQ 牧场详情进入返祖预览，完整凭据到达确认接口，499 玩耍一次达羁绊', async t => {
  const reference = `r1_${'z'.repeat(13)}_sp_${'a'.repeat(13)}_${'f'.repeat(24)}`;
  const pet = {
    id: 15, displayName: '赤纹狐', state: 'pasture', realmName: '筑基初期',
    remainingSeconds: 90000, bloodline: 3, rank: 0, affection: 499, relation: '默契',
    canPlay: true, canMove: true, growth: 'rebirth', cultivationGainPercent: 120, bloodlineAttributePercent: 50
  };
  const { app, requests } = await gameFixture(t, request => {
    const operation = request.path.split('/').at(-1);
    switch (operation) {
      case 'spirit-pet.pasture':
        return businessEnvelope(request.bid, { level: 1, capacity: 4, occupied: 1, pets: [pet] });
      case 'spirit-pet.detail':
        return businessEnvelope(request.bid, pet);
      case 'spirit-pet.growth-preview':
        return businessEnvelope(request.bid, {
          confirmationRef: reference, petId: 15, displayName: '赤纹狐', kind: 'rebirth', bloodline: 3, rank: 0, nextGrade: 4,
          effect: '同境界五维属性上限 50% → 75%',
          cost: { materials: [{ itemId: 901, quantity: 11 }], spiritStones: 0 },
          materialNames: { 901: '血脉精华' }
        });
      case 'spirit-pet.growth-confirm':
        return businessEnvelope(request.bid, { pet: { id: 15, bloodline: 4, godRank: 0 } });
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
  assert.ok(pasture.commands.includes('/我的灵宠'));
  const detailCommand = pasture.commands.find(command => command === '/灵宠详情 15');
  assert.ok(detailCommand);
  const detail = await dispatch(detailCommand);
  assert.match(detail.text, /499\/500.*默契/);
  assert.match(detail.text, /1 天 1 小时/);
  assert.match(detail.text, /血脉养成：珍[\s\S]+同境界五维属性上限 50%[\s\S]+好感收益：喂养和吞噬修为 120%/);
  const rebirth = detail.commands.find(command => command === '/灵宠提升血脉 15');
  const play = detail.commands.find(command => command === '/灵宠玩耍 15');
  assert.ok(rebirth && play);
  const preview = await dispatch(rebirth);
  assert.match(preview.text, /血脉：珍 → 奇[\s\S]+收益：.*50% → 75%/);
  assert.match(preview.text, /血脉精华 ×11/);
  assert.doesNotMatch(preview.text, /灵石 ×/);
  const confirm = preview.commands.find(command => command.startsWith('/确认灵宠进阶 '));
  assert.equal(confirm, `/确认灵宠进阶 ${reference}`);
  assert.ok(confirm && [...confirm].length <= 80);
  assert.match((await dispatch(confirm.slice(0, -1))).text, /确认编号无效/);
  assert.equal(requests.length, 3);
  assert.match((await dispatch(confirm)).text, /奇血脉/);
  assert.match((await dispatch(confirm)).text, /奇血脉/);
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
        return businessEnvelope(request.bid, { pet: { id: 19, state: 'pasture' } });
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
  assert.match(receipt.text, /位置：已入山/);
  assert.ok(receipt.commands.includes('/灵宠山'));
  const mountain = await dispatch('/灵宠山');
  for (const command of ['/灵宠山 新增', '/灵宠山 替换']) {
    assert.ok(mountain.commands.includes(command));
    assert.match((await dispatch(command)).text, /待加入灵宠/);
  }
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
    ['rebirth', 1, 2, 4],
    ['rebirth', 2, 3, 7],
    ['rebirth', 3, 4, 11],
    ['rebirth', 4, 5, 16],
    ['extend-life', 5, 0, 3]
  ] as const;
  const names = { 901: '血脉精华', 90: '凝气果' } as const;
  const bloodlines = ['', '凡', '灵', '珍', '奇', '神'];
  const life = { beforeSeconds: 450000, afterSeconds: 1054800, addedDays: 7 };
  let quote: Record<string, unknown> = {};
  let resultPet = { id: 15, bloodline: 1, godRank: 0 };
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.detail':
        return businessEnvelope(request.bid, {
          id: 15, displayName: '赤纹狐', state: 'storage', remainingSeconds: 450000, bloodline: 5,
          rank: 2, godRankMax: 5, godRankPaused: true, godRankBonusPercent: 4, cultivationGainPercent: 120,
          affection: 0, relation: '陌生', canExtendLife: true
        });
      case 'spirit-pet.growth-preview':
        if (record(request.body.arguments).kind === 'ascend') {
          return businessEnvelope(request.bid, undefined, [{
            title: '神阶暂未开放', heading: '', text: '神阶暂未开放，神脉精华暂无获取途径。',
            buttons: [{ label: '返回灵宠', command: '/灵宠详情 15' }], advice: []
          }]);
        }
        return businessEnvelope(request.bid, { ...quote, confirmationRef: reference });
      case 'spirit-pet.growth-confirm':
        return businessEnvelope(request.bid, { pet: resultPet, growth: quote });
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
  assert.match(detail.text, /血脉养成：神 · 神阶 2\/5[\s\S]+神阶提升：暂未开放[\s\S]+生命上限和双攻 \+4%/);
  assert.ok(!detail.commands.includes('/灵宠提升神阶 15'));
  for (const action of ['灵宠提升神阶', '灵宠升阶']) {
    const paused = await dispatch(`/${action} 15`);
    assert.match(paused.text, /神脉精华暂无获取途径/);
    assert.ok(paused.commands.includes('/灵宠详情 15'));
    assert.ok(!paused.commands.some(command => command.startsWith('/确认灵宠进阶')));
  }
  for (const [kind, bloodline, nextGrade, quantity] of steps) {
    const isLife = kind === 'extend-life';
    const materials = [{ itemId: isLife ? 90 as const : 901 as const, quantity }];
    const label = isLife ? '延寿' : '提升血脉';
    quote = { petId: 15, displayName: '赤纹狐', kind, bloodline, rank: 0, nextGrade, effect: '效果样本',
      cost: { materials, spiritStones: isLife ? 400 : 0 }, materialNames: names, ...(isLife ? { life } : {}) };
    resultPet = { id: 15, bloodline: isLife ? bloodline : nextGrade, godRank: 0 };
    const preview = await dispatch(`/灵宠${label} 15`);
    const command = `/${isLife ? '确认灵宠延寿' : '确认灵宠进阶'} ${reference}`;
    assert.ok(preview.commands.includes(command) && [...command].length <= 80);
    assert.ok(preview.commands.includes(`/取消灵宠预览 ${reference}`));
    assert.deepEqual(requests.at(-1)?.body.arguments, { petId: 15, kind });
    if (isLife) {
      assert.match((await dispatch(command.slice(0, -1))).text, /确认编号无效/);
    }
    assert.match(preview.text, new RegExp(`${label}预览`));
    const receipt = await dispatch(command);
    assert.deepEqual(requests.at(-1)?.body.arguments, { confirmationRef: reference });
    assert.ok(receipt.commands.includes('/灵宠详情 15'));
    const change = isLife ? '5 天 5 小时 → 12 天 5 小时（+7 天）'
      : `${bloodlines[bloodline]} → ${bloodlines[nextGrade]}`;
    for (const bubble of [preview.text, receipt.text]) {
      assert.ok(bubble.includes(change), bubble);
      if (isLife) {
        assert.match(bubble, /灵石 ×400/);
      } else {
        assert.doesNotMatch(bubble, /灵石 ×|元灵果|天灵果|玉髓芝/);
      }
      for (const { itemId, quantity } of materials) {
        assert.ok(bubble.includes(`${names[itemId]} ×${quantity}`), bubble);
      }
    }
    assert.match(receipt.text, /消耗：/);
    if (kind === 'rebirth' && nextGrade === 5) {
      assert.match(receipt.text, /达到神血脉/);
    }
    if (isLife) {
      assert.equal((await dispatch(command)).text, receipt.text);
    }
  }
  quote = {
    petId: 15, displayName: '赤纹狐', kind: 'rebirth', bloodline: 5, rank: 0, nextGrade: 5, nextRefinement: 1,
    effect: '额外增加同境界基础生命、双攻、双防各 25%',
    cost: { materials: [{ itemId: 901, quantity: 2 }], spiritStones: 0 }, materialNames: names
  };
  for (const bubble of [(await dispatch('/灵宠提升血脉 15')).text, (await dispatch(`/确认灵宠进阶 ${reference}`)).text]) {
    assert.match(bubble, /血脉精修：\+0.00 倍 → \+0.25 倍/);
    assert.match(bubble, /血脉精华 ×2/);
  }

});
