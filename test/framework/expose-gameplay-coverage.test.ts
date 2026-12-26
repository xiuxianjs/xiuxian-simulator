import { rememberGameplay } from '../../src/agent-play/guidance-session';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Expose, ResultCode, shutdownLogger } from 'alemonjs';
import { gameExpose, GAME_EXPOSE_PROTOCOL } from '../../src/expose';
import { businessEnvelope, gameFixture } from './fixture';

import {
  readConfirmationTargets,
  rememberConfirmation,
  confirmationOptions,
  confirmationGate,
  acknowledgeConfirmationOptions
} from '../../src/agent-play/game-confirmation';
import { conversationConfirmations } from '../../src/expose/conversation-confirmations';
import { playTopic } from '../../src/agent-play/play-context';
after(() => shutdownLogger());

const ref = (kind: string) => 'r1_1_' + kind + '_a_' + 'a'.repeat(24);
const reply = { title: '选项', heading: '', text: '查看', buttons: [], advice: [] };
const quote = { action: 'start', message: '预览', stageId: 2, confirmationRef: ref('bt') };
const material = {
  realmName: '筑基初期', bloodline: 3, refinement: 2, affection: 42, cultivation: 25, goal: 600, expiresAt: 1900000000,
  talent: { primary: 'life', primaryPercent: 15, secondary: 'speed', secondaryPercent: 10, generalPercent: 5 }, coTalent: '灵佑'
};
const training = {
  input: { kind: 'breakthrough', petId: 7 },
  before: 1,
  after: 2,
  cost: { spiritStones: 12, materials: [] },
  canFightAfter: false
};
const page = { page: 1, pages: 1, total: 0, pets: [] };
const cases: [string, object, string, object, object, object?][] = [
  [
    'confirm_spirit_pet_listing',
    { confirmationRef: ref('sm') },
    'spirit-pet.market-listing-confirm',
    { confirmationRef: ref('sm') },
    { listingId: 9, spiritPetId: 7, totalPrice: 100, feeAmount: 5, message: '已上架' }
  ],
  [
    'search_inventory',
    { keyword: '聚灵丹' },
    'storage.search',
    { keyword: '聚灵丹', page: 1 },
    { items: [], page: 1, totalPages: 1, total: 0 }
  ],
  [
    'continue_inventory_search',
    { searchReference: 'a'.repeat(24), page: 2 },
    'storage.search',
    { searchReference: 'a'.repeat(24), page: 2 },
    { items: [], page: 2, totalPages: 2, total: 6 }
  ],
  ['get_treasure_catalog', {}, 'treasures.catalog', {}, []],
  [
    'get_public_player_loadout',
    { targetUid: 9 },
    'profile.loadout',
    { target: { uid: 9 } },
    { profile: { uid: 9, mid: 'hidden', name: '道友', activeTitle: '', realmName: '炼气' }, found: true, hideProfile: true },
    { profile: { uid: 9, name: '道友', activeTitle: '', realmName: '炼气' }, hideProfile: true }
  ],
  ['compare_battle_power', { targetUid: 9 }, 'profile.powerComparison', { target: { uid: 9 } }, { status: 'hidden' }],
  ['preview_companion_breakup', {}, 'companion.breakup', { confirmed: false }, { mode: 'preview', partnerName: '道友' }],
  ['preview_quick_peiyuan', { quantity: 2 }, 'peiyuan.quick', { mode: 'preview', quantity: '2' }, reply],
  [
    'preview_periodic_pack_reset',
    { period: 'weekly' },
    'recharge.periodic-pack-reset',
    { period: 'weekly', mode: 'preview', private: true },
    { period: 'weekly', periodStart: '2026-12-21', periodEnd: '2026-12-28', reference: ref('q') },
    { mode: 'preview', periodStart: '2026-12-21', periodEnd: '2026-12-28', reference: ref('q') }
  ],
  [
    'get_fishing_daily_supply',
    {},
    'fishing.daily-supply',
    {},
    { rulesVersion: 'v1', view: 'daily-supply', title: '每日补给', sections: [], footer: [], status: 'ready' }
  ],
  [
    'claim_fishing_daily_supply',
    { date: '2026-12-21', name: '聚鳞散' },
    'fishing.daily-supply',
    { date: '2026-12-21', chumType: 'basic' },
    { rulesVersion: 'v1', view: 'daily-supply', title: '每日补给', sections: [], footer: [], status: 'done' }
  ],
  ['get_pending_encounter', {}, 'online-encounter.pending', {}, { pending: null }, {}],
  [
    'claim_online_encounter',
    { id: '18446744073709551615', choice: 2 },
    'online-encounter.claim',
    { id: '18446744073709551615', choice: 2 },
    { title: '奇遇', reveal: '结果', reward: { name: '灵石', quantity: 1 } }
  ],
  ['get_pursuit_board', {}, 'pvp.pursuit-board', { page: 1 }, { items: [], page: 1, count: 0 }],
  [
    'preview_body_training_start',
    { stageId: 2, multiplier: '4' },
    'bodyTraining.preview',
    { action: 'start', stageId: 2, multiplier: 4 },
    { ...quote, quoteToken: 'internal' },
    quote
  ],
  [
    'confirm_body_training',
    { confirmationRef: ref('bt') },
    'bodyTraining.action',
    { confirmationRef: ref('bt') },
    { action: 'start', message: '已执行' }
  ],
  [
    'preview_fate_target',
    { category: '修行', target: 'X2' },
    'fate.command',
    { mode: 'preview', category: '修行', target: 'X2', source: 'panel' },
    reply
  ],
  ['vitality_activity', { activity: '听曲' }, 'vitality.command', { mode: 'listen' }, reply],
  [
    'get_recyclable_items',
    { category: 'skill_book' },
    'recycle.command',
    { action: 'list', category: 'skill_book', page: 1 },
    { mode: 'list', page: 1, pages: 1, total: 0, items: [] }
  ],
  [
    'confirm_recycle',
    { reference: ref('rc') },
    'recycle.command',
    { action: 'confirm', category: 'soul_artifact', reference: ref('rc') },
    { mode: 'blocked', reason: '已上架' }
  ],
  ['get_spirit_pets', {}, 'spirit-pet.collection', { page: 1, state: '' }, page],
  ['get_spirit_pet_bestiary', {}, 'spirit-pet.bestiary', {}, { activeCount: 0, entries: [], species: [], lifeBonusBps: 0 }],
  [
    'get_spirit_pet_training_options',
    { petId: 7, kind: 'devour' },
    'spirit-pet.training-options',
    { petId: 7, kind: 'devour', page: 1 },
    { page: 1, pages: 1, total: 1, name: '赤纹狐', before: 1, goal: 600, items: [{ id: 8, name: '碧鳞蟾', gain: 150, material }] }
  ],
  [
    'preview_spirit_pet_devour',
    { petId: 7, materialPetId: 8 },
    'spirit-pet.training-preview',
    { petId: 7, materialPetId: 8, kind: 'devour' },
    { input: { kind: 'devour', petId: 7, materialPetId: 8 }, before: 1, after: 151, cost: { spiritStones: 0 }, material, confirmationRef: ref('st') }
  ],
  [
    'preview_spirit_pet_breakthrough',
    { petId: 7 },
    'spirit-pet.training-preview',
    { petId: 7, kind: 'breakthrough' },
    { ...training, confirmationRef: ref('st') }
  ],
  [
    'confirm_spirit_pet_training',
    { confirmationRef: ref('st'), acknowledgeOverRealm: true },
    'spirit-pet.training-confirm',
    { confirmationRef: ref('st'), acknowledgeOverRealm: true },
    { training, professionExperienceGained: 0 }
  ],
  [
    'get_spirit_pet_encounters',
    { batchId: 8 },
    'spirit-pet.encounter-page',
    { batchId: 8, page: 1 },
    { page: 1, pages: 1, total: 1, events: [{ id: 5, state: 'pending', ownerId: 44 }] },
    { page: 1, pages: 1, total: 1, events: [{ id: 5, state: 'pending' }] }
  ],
  [
    'get_spirit_pet_loadout_candidates',
    { kind: 'equipment' },
    'spirit-pet.loadout-candidates',
    { kind: 'equipment', page: 1 },
    { page: 1, pages: 1, total: 0, items: [] }
  ],
  ['get_sellable_spirit_pets', {}, 'spirit-pet.market-sellable', { page: 1 }, page],
  [
    'get_spirit_war_leaderboard',
    { battlefield: 2 },
    'leaderboard.spirit-war',
    { page: 1, battlefield: 2 },
    { page: 1, totalPages: 1, total: 0, items: [], self: null },
    { page: 1, totalPages: 1, total: 0, items: [], gap: '', scope: '' }
  ],
  [
    'get_scarecrow_loadout',
    {},
    'scarecrow.loadout-view',
    {},
    { target: { realmName: '炼气', hp: 123, physicalDefense: 23, magicDefense: 33 }, overrides: [] },
    {
      target: { realmName: '炼气', hp: '123', physicalDefense: '23', magicDefense: '33' },
      overrides: [],
      slots: [],
      choices: [],
      page: 1,
      total: 1
    }
  ],
  ['get_shop_raid_board', {}, 'shop-raid.board', { convoyId: 0 }, { items: [] }],
  [
    'preview_shop_raid_fight',
    { convoyId: 5, revision: 2 },
    'shop-raid.guard-preview',
    { convoyId: 5, revision: 2 },
    { mainGuardId: 7, reverseEligible: false, baseQiCost: 1 }
  ],
  ['get_status_effects', {}, 'status-effects.list', {}, { items: [] }],
  [
    'guild_rivalry',
    { action: 'beast' },
    'guild.rivalry',
    { action: 'beast', target: 0, ref: '', private: true },
    { Title: '镇宗神兽', Lines: ['个人：已照料'], Buttons: null, Ref: ref('gr') },
    { title: '镇宗神兽', lines: ['个人：已照料'], buttons: [], confirmationRef: ref('gr') }
  ]
];

test('新增玩法通过真实 Expose 和 HTTP 传递固定操作、原参数及白名单回执', async t => {
  let response: unknown;
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, response), 200, {}, 30000);
  await app.mount({ expose: gameExpose }, undefined, 'xiuxian-game');
  const event = app.events.privateMessage({ platform: 'qq-bot', userId: 'player' });
  const client = Expose.create();
  for (const [name, input, op, args, raw, expected] of cases)
    await t.test(name, async () => {
      response = Array.isArray(raw) ? raw : { ...raw, internalOnly: 'hidden' };
      const invoke = () => app.invoke(event, () => client.call(GAME_EXPOSE_PROTOCOL, 'xiuxian-game', name, input), 'ai-plugin');
      const r = await invoke();
      assert.deepEqual(r.errors, []);
      assert.deepEqual(r.messages, []);
      assert.deepEqual(r.actions, []);
      assert.equal(r.value.ok, true, JSON.stringify(r.value));
      if (!r.value.ok) return;
      const request = requests.at(-1)!;
      assert.equal(request.path, '/api/v2/robot/business/' + op);
      assert.equal(request.bid, 'player');
      assert.deepEqual(request.body.arguments, args);
      assert.deepEqual((r.value.data as { result: unknown }).result, expected ?? raw);
      if (name === 'confirm_spirit_pet_training' || name === 'get_spirit_pets') {
        assert.ok(request.idempotencyKey);
        assert.equal((await invoke()).value.ok, true);
        assert.equal(requests.at(-1)!.idempotencyKey === request.idempotencyKey, name.startsWith('confirm'));
      }
    });
});

test('限制群聊数据、万花坊开关、确认类型、私自指定主体和无效参数', async t => {
  const { app, requests } = await gameFixture(t, r =>
    businessEnvelope(r.bid, { Title: '宗门灵晶', Lines: ['个人：99'], Ref: ref('gr'), Buttons: [] })
  );
  await app.mount({ expose: gameExpose }, undefined, 'xiuxian-game');
  const event = app.events.groupMessage({ platform: 'qq-bot', userId: 'player' });
  const client = Expose.create();
  const call = (name: string, input: object) =>
    app.invoke(event, () => client.call(GAME_EXPOSE_PROTOCOL, 'xiuxian-game', name, input), 'ai-plugin');
  for (const [name, input] of [
    ['get_spirit_pets', { uid: 9 }],
    ['get_spirit_pets', { page: 0 }],
    ['claim_online_encounter', { choice: 3, id: '4' }],
    ['confirm_spirit_pet_training', { confirmationRef: ref('sm') }],
    ['confirm_recycle', { reference: ref('st') }],
    ['confirm_guild_rivalry', { confirmationRef: ref('bt') }],
    ['confirm_pursuit_fight', { confirmation: ref('pp') }],
    ['confirm_shop_raid_fight', { convoyId: 2, revision: 1, mainGuardId: 3, teamId: 8, reverseConfirmed: true }],
    ['preview_spirit_pet_feed', { petId: 7, feeds: [] }],
    ['get_wanhuafang', {}],
    ['guild_rivalry', { action: 'beast', private: true }]
  ] as const)
    assert.equal((await call(name, input)).value.ok, false, name);
  assert.equal(requests.length, 0);
  const r = await call('guild_rivalry', { action: 'weeklyPay' });
  assert.equal(r.value.ok, true);
  assert.equal((requests.at(-1)!.body.arguments as { private: boolean }).private, false);
  assert.doesNotMatch(JSON.stringify(r.value), /个人：99|r1_1_gr/);
});

test('对话目录可发现新增主题，原炼体预览未送达和同条消息均不可确认', async t => {
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, quote));
  await app.mount({ expose: gameExpose }, undefined, 'xiuxian-game');
  const client = Expose.create();
  for (const [word, topic] of [
    ['灵宠山', 'pets'],
    ['炼体', 'body'],
    ['商运', 'convoy'],
    ['宗门活动', 'rivalry'],
    ['稻草人', 'practice'],
    ['改命', 'fate'],
    ['垂钓', 'fishing'],
    ['物品回收', 'recycle'],
    ['在线奇遇', 'encounters']
  ]) {
    assert.equal(playTopic(word), topic);
  }
  const options = { platform: 'qq-bot', botId: 'test', userId: 'owner' };
  const result = await app.invoke(
    app.events.privateMessage({ ...options, messageId: 'preview01', text: '炼体' }),
    async () => {
      const catalog = client.list(GAME_EXPOSE_PROTOCOL)[0];
      const targets = readConfirmationTargets(conversationConfirmations, new Set(Object.keys(catalog.actions)));
      const context = await client.call(GAME_EXPOSE_PROTOCOL, 'xiuxian-game', 'get_play_context', { topic: 'body' });
      assert.equal(context.ok, true);
      if (context.ok)
        assert.ok(
          (context.data as { capabilities: { action: string }[] }).capabilities.some(
            item => item.action === 'preview_body_training_start'
          )
        );
      const input = { stageId: 2, multiplier: '4' };
      const preview = await client.call(GAME_EXPOSE_PROTOCOL, 'xiuxian-game', 'preview_body_training_start', input);
      assert.equal(preview.ok, true);
      rememberGameplay('preview_body_training_start', preview);
      rememberConfirmation('preview_body_training_start', preview, input, targets);
      const choices = confirmationOptions();
      assert.match(choices, /确认开始炼体/);
      assert.ok(confirmationGate('confirm_body_training', { confirmationRef: ref('bt') }, targets));
      acknowledgeConfirmationOptions(choices);
      return choices.match(/\[\[([^\]]+)\]\]/)?.[1];
    },
    'ai-plugin'
  );
  assert.deepEqual(result.errors, []);
  assert.ok(result.value);
  const decision = await app.invoke(
    app.events.privateMessage({ ...options, messageId: 'decision01', text: result.value }),
    () => {
      const targets = readConfirmationTargets(
        conversationConfirmations,
        new Set(Object.keys(client.list(GAME_EXPOSE_PROTOCOL)[0].actions))
      );
      assert.ok(confirmationGate('confirm_body_training', { confirmationRef: ref('st') }, targets));
      return confirmationGate('confirm_body_training', { confirmationRef: ref('bt') }, targets);
    },
    'ai-plugin'
  );
  assert.deepEqual(decision.errors, []);
  assert.equal(decision.value, undefined);
  assert.equal(requests.length, 1);
});

test('群福利沿用 QQ 群主登记且群聊仅返回汇总', async t => {
  const { app, requests } = await gameFixture(t, r =>
    businessEnvelope(r.bid, {
      members: 100,
      registered: 11,
      active: [1, 2, 3, 4, 5, 6, 10],
      dates: ['12-12', '12-13', '12-14', '12-15', '12-16', '12-17', '12-18'],
      limit: 1,
      used: 0,
      remaining: 1,
      nextLimit: 3,
      nextActive: 30,
      nextMembers: 300,
      missingMembers: 200,
      missingActive: 20,
      page: 1,
      pages: 3,
      players: [{ id: 42, name: '青云', active: [true, false, false, false, false, false, true] }],
      recipient: 42,
      name: '青云',
      days: 30,
      reference: ref('qb')
    })
  );
  await app.mount({ expose: gameExpose }, undefined, 'xiuxian-game');
  const client = Expose.create();
  const options = { platform: 'qq-bot', botId: 'guild-bot', userId: 'sender' };
  app.actions.on('member.info', () => [{ code: ResultCode.Ok, message: 'ok', data: { UserId: 'sender', Role: 'owner' } }]);
  app.actions.on('guild.info', () => [{ code: ResultCode.Ok, message: 'ok', data: { GuildId: 'group', MemberCount: 100 } }]);
  const home = await app.invoke(
    app.events.groupMessage({ ...options, channelId: 'group' }),
    () => client.call(GAME_EXPOSE_PROTOCOL, 'xiuxian-game', 'get_group_owner_benefit', {}),
    'ai-plugin'
  );
  assert.equal(home.value.ok, true, JSON.stringify(home.value));
  assert.doesNotMatch(JSON.stringify(home.value), /青云|r1_1_qb/);
  const records = await app.invoke(
    app.events.privateMessage(options),
    () => client.call(GAME_EXPOSE_PROTOCOL, 'xiuxian-game', 'get_group_benefit_records', { action: 'players' }),
    'ai-plugin'
  );
  assert.equal(records.value.ok, true, JSON.stringify(records.value));
  assert.match(JSON.stringify(records.value), /青云/);
  assert.deepEqual(requests.at(-1)?.body.arguments, { action: 'players', page: 1, role: 'owner', members: 100, groupId: 'group' });
});

test('所有对话目录可翻页发现完整注册动作，灵宠第二页不重复，不调用游戏服务', async t => {
  const { app, requests } = await gameFixture(t, () => {
    throw new Error('unexpected read');
  });
  await app.mount({ expose: gameExpose }, undefined, 'xiuxian-game');
  const client = Expose.create();
  const run = await app.invoke(
    app.events.privateMessage({ platform: 'qq-bot', userId: 'reader' }),
    async () => {
      type Page = {
        page: number;
        totalPages: number;
        capabilityCount: number;
        directory: { id: string; capabilityCount: number }[];
        capabilities: { action: string }[];
      };
      const get = async (topic: string, page: number) => {
        const response = await client.call(GAME_EXPOSE_PROTOCOL, 'xiuxian-game', 'get_play_context', { topic, page });
        assert.equal(response.ok, true, topic);
        if (!response.ok) throw Error(topic);
        return response.data as Page;
      };
      const all = new Set<string>();
      for (const { id, capabilityCount } of (await get('', 1)).directory) {
        const names = new Set<string>();
        const pages = Math.ceil(capabilityCount / 40);
        if (id === 'pets') assert.ok(pages > 1);
        for (let page = 1; page <= pages; page++) {
          const data = await get(id, page);
          assert.equal(data.page, page);
          assert.equal(data.totalPages, pages);
          assert.ok(data.capabilities.length <= 40);
          for (const { action } of data.capabilities) {
            assert.equal(names.has(action), false, action);
            names.add(action);
            all.add(action);
          }
        }
        assert.equal(names.size, capabilityCount, id);
      }
      const excluded = ['get_play_context', 'get_conversation_contract', 'get_execution_policy', 'route_conversation'];
      assert.deepEqual(
        [...all].sort(),
        Object.keys(client.list(GAME_EXPOSE_PROTOCOL)[0].actions)
          .filter(name => !excluded.includes(name))
          .sort()
      );
    },
    'ai-plugin'
  );
  assert.deepEqual(run.errors, []);
  assert.equal(requests.length, 0);
});
