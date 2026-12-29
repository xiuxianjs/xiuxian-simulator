import { createMarkdownText } from '../../node_modules/@alemonjs/qq-bot/lib/format.js';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('QQ 扫荡回执可打开本批灵宠事件，收取当前页并区分逃跑', async t => {
  const claimRef = `r1_${'z'.repeat(13)}_se_${'a'.repeat(13)}_${'f'.repeat(24)}`;
  const abandonRef = `r1_1_sa_abc_${'e'.repeat(24)}`;
  const entry = { batchId: 97, state: 'pending', dungeonName: '万毒谷', realmName: '筑基初期', remainingSeconds: 1430 };
  const events = [
    { ...entry, id: 101, round: 2, speciesName: '赤纹狐', bloodline: 1 },
    { ...entry, id: 102, round: 7, species: 'wandudiao', speciesName: '万毒貂', bloodline: 2 }
  ];
  const sweep = { dungeonName: '万毒谷', times: 10, totalSpiritCost: 260, totalExp: 100, currency: [], items: [], spiritPetEncounters: events };
  const { app, requests } = await gameFixture(t, request => {
    const operation = request.path.split('/').at(-1);
    switch (operation) {
      case 'spirit-pet-portraits':
        return [{ species: 'wandudiao', bloodline: 2, imageUrl: 'https://images.example.test/pet-card-ling.png' }];
      case 'dungeon.catalog':
        return businessEnvelope(request.bid, {
          items: [], currentPage: 1, totalPages: 1, total: 0,
          mentalValue: 250, inTeam: false, realmLevel: 14, realmStageLevel: 2,
          canUseMeridian: true, canMatchDungeon: true, canUseSpiritPet: true
        });
      case 'dungeon.sweep':
        return businessEnvelope(request.bid, { outcome: 'result', dungeonId: 3, data: sweep });
      case 'dungeon.sweep-free':
        return businessEnvelope(request.bid, { sweptDungeons: [sweep], totalTimes: 10, totalExp: 100, totalSpiritCost: 0 });
      case 'online-encounter.check':
        return businessEnvelope(request.bid, { triggered: false, pending: null, nextCheckAt: '2099-01-01T00:00:00Z', nextGameDayAt: '2099-01-01T16:00:00Z', quotaExhausted: false });
      case 'spirit-pet.encounter-page': {
        const args = request.body.arguments as { eventId?: number; batchId?: number };
        const displayed = args.eventId ? events.filter(row => row.id === args.eventId) : events;

        return businessEnvelope(request.bid, {
          batchId: args.batchId ?? 0, page: 1, pages: 1, total: displayed.length, events: displayed, claimRef
        });
      }
      case 'spirit-pet.claim-page':
        return businessEnvelope(request.bid, {
          encounters: [{ ...events[0], state: 'claimed', petId: 41 }, { ...events[1], state: 'escaped' }],
          encounterNames: { 101: '赤纹狐', 102: '万毒貂' }
        });
      case 'spirit-pet.claim':
        return businessEnvelope(request.bid, { encounters: [{ ...events[1], state: 'claimed', petId: 42 }] });
      case 'spirit-pet.storage':
        return businessEnvelope(request.bid, {
          occupied: 0, capacity: 4, hasVacancy: true, page: 1, pages: 1, total: 1,
          pets: [{ id: 41, displayName: '赤纹狐', canMove: true, realmName: '筑基初期', remainingSeconds: 86400 }]
        });
      case 'spirit-pet.abandon-preview':
        if ((request.body.arguments as { eventIds: number[] }).eventIds.length > 1) {
          return businessEnvelope(request.bid, { petNames: ['赤纹狐', '万毒貂'], confirmationRef: abandonRef });
        }
        return businessEnvelope(request.bid, { encounters: [events[1]], names: { 102: '万毒貂' }, confirmationRef: abandonRef });
      case 'spirit-pet.abandon-confirm':
        return businessEnvelope(request.bid, { encounters: [{ ...events[1], state: 'abandoned' }] });
      default:
        throw new Error(`unexpected operation ${operation}`);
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

  const paid = await dispatch('/扫荡秘境 #3 10');
  const free = await dispatch('/扫荡免费秘境');
  assert.match(paid.text, /本批命中 2 只/);
  assert.match(free.text, /本批命中 2 只/);
  const eventLink = paid.commands.find(command => command === '/秘境灵宠事件 批次 97');
  assert.ok(eventLink && free.commands.includes(eventLink));
  const list = await dispatch(eventLink);
  assert.equal(requests.find(request => request.path.endsWith('spirit-pet.encounter-page'))?.storagePage, 'v1');
  assert.deepEqual(requests.find(request => request.path.endsWith('spirit-pet.encounter-page'))?.body.arguments, { batchId: 97, page: 1 });
  assert.match(list.text, /第 2 轮/);
  assert.ok(list.commands.includes('/查看秘境'));
  assert.ok(!list.commands.includes('/灵宠山'));
  const catalog = await dispatch('/查看秘境');
  assert.ok(catalog.commands.includes('/秘境灵宠事件'));
  const pending = await dispatch('/秘境灵宠事件');
  assert.match(pending.text, /赤纹狐/);
  assert.ok(pending.commands.includes('/查看秘境'));
  assert.ok(!pending.commands.includes('/灵宠山'));
  assert.match(list.text, /收取剩余：23 分 50 秒/);
  assert.equal((list.text.match(/批次 #\d+/g) ?? []).length, 1);
  const claim = list.commands.find(command => command.startsWith('/收取本页灵宠 '));
  assert.ok(claim && [...claim].length <= 80);
  const invalid = await dispatch(`/收取本页灵宠 ${claimRef.slice(0, -1)} 本批`);
  assert.match(invalid.text, /操作编号无效/);
  assert.equal(requests.filter(request => request.path.endsWith('spirit-pet.claim-page')).length, 0);
  const receipt = await dispatch(claim);
  assert.match(receipt.text, /已收取：1 只 · 赤纹狐 #41/);
  assert.match(receipt.text, /已逃跑：1 只 · 万毒貂\s*（事件 #102）/);
  assert.ok(receipt.commands.includes('/灵宠详情 41'));
  assert.ok(receipt.commands.includes('/秘境灵宠事件 批次 97'));
  const join = receipt.commands.find(command => command === '/灵宠山 新增 灵宠 41');
  assert.ok(join);
  assert.match((await dispatch(join)).text, /待加入灵宠/);
  assert.deepEqual(requests.find(request => request.path.endsWith('spirit-pet.storage'))?.body.arguments, { page: 1, focusPetId: 41 });
  assert.equal(requests.find(request => request.path.endsWith('spirit-pet.claim-page'))?.petBubble, 'v1');
  assert.deepEqual(requests.find(request => request.path.endsWith('spirit-pet.claim-page'))?.body.arguments, { confirmationRef: claimRef });

  assert.ok(!list.commands.includes('/放弃灵宠事件 102'));
  const eventCardLink = list.commands.find(command => command === '/秘境灵宠事件 查看 102 97 1');
  assert.ok(eventCardLink);
  const eventCard = await dispatch(eventCardLink);
  const cardMarkdown = eventCard.nodes.flatMap(node => node.type === 'Markdown' ? [createMarkdownText(node.value, 'c2c')] : []).join('\n');
  assert.match(cardMarkdown, /https:\/\/images\.example\.test\/pet-card-ling\.png[\s\S]+万毒貂/);
  assert.ok(eventCard.nodes.some(node => node.type === 'ButtonGroup' || node.type === 'BT.group'));
  const collect = eventCard.commands.find(command => command === '/收取灵宠事件 102 本批');
  assert.ok(collect);
  const collected = await dispatch(collect);
  assert.ok(collected.commands.includes('/灵宠山 新增 灵宠 42'));
  assert.ok(collected.commands.includes('/秘境灵宠事件 批次 97'));
  assert.ok((await dispatch('/收取灵宠事件 102')).commands.includes('/秘境灵宠事件'));
  assert.doesNotMatch(eventCard.text, /我战本动店/);
  const abandon = eventCard.commands.find(command => command === '/放弃灵宠事件 102 本批');
  assert.ok(abandon);
  const preview = await dispatch(abandon);
  const previewRequest = requests.find(request => request.path.endsWith('spirit-pet.abandon-preview'));
  assert.equal(previewRequest?.storagePage, 'v1');
  assert.deepEqual(previewRequest?.body.arguments, { eventIds: [102] });
  assert.doesNotMatch(preview.text, /我战本动店/);
  assert.match(preview.text, /灵宠：万毒貂/);
  assert.ok(preview.commands.includes(`/取消灵宠预览 ${abandonRef}`));
  assert.equal(requests.filter(request => request.path.endsWith('spirit-pet.abandon-confirm')).length, 0);
  const multiple = await dispatch('/放弃灵宠事件 102 101');
  assert.match(multiple.text, /灵宠：赤纹狐、万毒貂/);
  assert.ok(multiple.commands.includes(`/确认放弃灵宠 ${abandonRef}`));
  const confirm = preview.commands.find(command => command === `/确认放弃灵宠 ${abandonRef} 本批`);
  assert.ok(confirm);
  const abandoned = await dispatch(confirm);
  assert.match(abandoned.text, /已放弃：1 只/);
  assert.ok(abandoned.commands.includes('/秘境灵宠事件 批次 97'));
  assert.ok(abandoned.commands.every(command => !command.startsWith('/灵宠山')));
  assert.equal(requests.find(request => request.path.endsWith('spirit-pet.abandon-confirm'))?.petBubble, 'v1');
  assert.deepEqual(requests.find(request => request.path.endsWith('spirit-pet.abandon-confirm'))?.body.arguments, { confirmationRef: abandonRef });
});

test('QQ 手动秘境奖励显示自己的灵宠并带查看和入住入口', async t => {
  const participant = { eligible: true, spiritCostPaid: 30, experienceGained: 30, currency: [], items: [] };
  const { app } = await gameFixture(t, request => request.path.endsWith('/spirit-pet-portraits')
    ? [{ species: 'wandudiao', bloodline: 1, imageUrl: 'https://images.example.test/pet-card-fan.png' }]
    : businessEnvelope(request.bid, {
    outcome: 'result',
    data: {
      dungeonId: 3, won: true, experienceGained: 60, spiritStoneGained: 0, battle: { winner: 'A', rounds: 3 }, drops: [],
      rewardsByUser: [
        { ...participant, userId: 1, spiritPetDrop: { petId: 41, name: '万毒貂', species: 'wandudiao', realmName: '筑基初期', bloodline: 1, lifeDays: 90 } },
        { ...participant, userId: 2, spiritPetDrop: { petId: 42, name: '万毒貂', realmName: '筑基初期', bloodline: 4, lifeDays: 90 } }
      ]
    }
  }));
  await app.mount({ responseRouter: router });
  const result = await app.dispatch(app.events.privateMessage({ text: '/秘境挑战 #3', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(result.messages.length, 2);
  const [battle, card] = result.messages;
  assert.equal(result.actions[card.actionIndex].results?.[0].code, ResultCode.Ok);
  assert.doesNotMatch(battle.text, /万毒貂|碧鳞蟾/);
  assert.match(card.text, /万毒貂 #41[\s\S]*筑基初期/);
  assert.match(card.text, /剩余寿命：90 天/);
  assert.doesNotMatch(card.text, /碧鳞蟾|我战本动店/);
  const markup = card.nodes.flatMap(node => node.type === 'Markdown' ? [createMarkdownText(node.value, 'c2c')] : []).join('\n');
  assert.match(markup, /https:\/\/images\.example\.test\/pet-card-fan\.png/);
  assert.ok(card.nodes.some(node => node.type === 'ButtonGroup' || node.type === 'BT.group'));
  assert.ok(card.commands.includes('/灵宠详情 41'));
  assert.ok(card.commands.includes('/灵宠山 新增 灵宠 41'));
});

test('扫荡批次保留已收取、已放弃和已逃跑记录', async t => {
  const event = { batchId: 97, dungeonName: '万毒谷', realmName: '筑基初期', remainingSeconds: 0, bloodline: 1 };
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, {
    batchId: 97, page: 2, pages: 2, total: 6, events: [
      { ...event, id: 101, round: 2, speciesName: '赤纹狐', state: 'claimed' },
      { ...event, id: 102, round: 3, speciesName: '碧鳞蟾', state: 'abandoned' },
      { ...event, id: 103, round: 5, speciesName: '金甲鹿', state: 'escaped' }
    ]
  }));
  await app.mount({ responseRouter: router });
  const result = await app.dispatch(app.events.privateMessage({ text: '/秘境灵宠事件 批次 97 2', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(result.messages.length, 1);
  const message = result.messages[0];
  assert.match(message.text, /赤纹狐[\s\S]+已收取[\s\S]+碧鳞蟾[\s\S]+已放弃[\s\S]+金甲鹿[\s\S]+已逃跑/);
  assert.doesNotMatch(message.text, /剩余时间/);
  assert.ok(message.commands.includes('/秘境灵宠事件 批次 97 1'));
  assert.ok(message.commands.every(command => !/^\/(收取|放弃)/.test(command)));
});
