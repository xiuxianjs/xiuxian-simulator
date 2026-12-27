import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import axios from 'axios';
import { Expose, shutdownLogger } from 'alemonjs';
import { createTestApp } from 'alemonjs/testing';
import { gameExpose, GAME_EXPOSE_PROTOCOL } from '../../src/expose';
import { commonQueryActions } from '../../src/expose/common-queries';

after(() => shutdownLogger());
const backend = { api_url: 'https://offline.invalid', robot_auth_token: 'offline' };
const boss = { stageLevel: 1, stageName: '炼气', activeTimeDesc: '每日', bossStatus: 'UNAVAILABLE', canChallenge: false, rewardPendingUntilEnd: true, config: { bossName: '凶兽', bossTitle: '凶兽', baseHp: 1000, dailyAttempts: 3, maxRounds: 10, activeStartHour: 10, activeEndHour: 12 }, isActive: false, hasInstance: false, totalDamage: 0, totalAttacks: 0, playerDamage: 0, playerAttacks: 0, remainingAttempts: 3, playerRank: null, claimableRewardCount: 0 };
const chapters = { mentalValue: 12.5, canUseMeridian: false, canUseSecondLayerFeature: false, inTeam: false, detail: null, overview: { chapters: [{ name: '山门', arc: '初入仙途', chapterNumber: 1, totalStars: 2, maxStars: 9, clearedCount: 1, stageCount: 3, claimableChestCount: 0, starsText: '2/9', progressText: '1/3', chestIcon: '' }], totalClaimableChests: 0, currentPage: 2, totalPages: 2, totalCount: 6, milestoneTotalStars: 2, milestoneTotal: 3, milestoneClaimed: 0, milestoneClaimable: 0, achievementLabel: '', showClaimAllChests: false } };
const detail = { ...chapters, overview: null, detail: { status: 'LOCKED', statusMessage: '未开放', chapterNumber: 2, chapterName: '下一章', arc: '初入仙途', totalStars: 0, maxStars: 9, canClaimChestCount: 0, maxChapterNumber: 2, eliteStagesCleared: false, showPrevChapter: true, showNextChapter: false, chests: [], stages: [] } };
const learnedBook = { id: 4, name: '剑诀', skillType: '战技', damageType: null, status: 1, statusText: '使用中', listText: '', slotText: '', attributeSummary: '', canHide: false, canReset: true, isHidden: 0, upgradeCount: 0, proficiency: 1, physicalAttack: 3, magicAttack: 0, physicalDefense: 0, magicDefense: 0, hp: 0, physicalAttackPercent: 0, magicAttackPercent: 0, physicalDefensePercent: 0, magicDefensePercent: 0, hpPercent: 0, speed: 0, critRate: 0, critDamage: 0, maxPhysicalAttack: 8, maxMagicAttack: 0, maxPhysicalDefense: 0, maxMagicDefense: 0, maxHp: 0, maxPhysicalAttackPercent: 0, maxMagicAttackPercent: 0, maxPhysicalDefensePercent: 0, maxMagicDefensePercent: 0, maxHpPercent: 0, maxSpeed: 0, maxCritRate: 0, maxCritDamage: 0 };
const cases: { action: string; path: string; input?: Record<string, unknown>; data: unknown; check: (data: any) => void }[] = [
  { action: 'get_meditation_progress', path: 'meditation/progress', data: { reason: 'not_started', success: false, message: '未闭关', hasSeclusionPassBonus: false, maxDurationMinutes: 480, qiBonusRate: 0, expBonusRate: 0, alreadyMeditating: false, elapsedMinutes: 0, qiSoFar: 0, expSoFar: 0, dailyRemaining: 0, maxDurationHours: 0, elapsedText: '', bonusLine: '', config: { QI_PER_INTERVAL: 1, INTERVAL_MINUTES: 15, DAILY_QI_CAP: 100, EXP_PER_ENERGY: 1, EXP_RECOVERY_EFFICIENCY: 1, RECOVERED_MENTAL_PER_INTERVAL: 1, EXP_PER_INTERVAL: 1, MAX_DURATION_MINUTES: 480 }, passPreview: { maxDurationMinutes: 480, qiBonusRate: 0, expBonusRate: 0 } }, check: d => { assert.equal(d.reason, 'not_started'); assert.equal(d.alreadyMeditating, false); } },
  { action: 'get_meditation_active', path: 'meditation/active', data: { active: true }, check: d => assert.equal(d.active, true) },
  { action: 'get_meditation_active', path: 'meditation/active', data: { active: false }, check: d => assert.equal(d.active, false) },
  { action: 'get_realm', path: 'realm/overview', data: { playerId: 7, experience: 120, realm: { id: 1, name: '炼气一层', level: 1, stageLevel: 1, experienceLimit: 100 }, breakthrough: { currentRealm: { id: 1, name: '炼气一层', level: 1, stageLevel: 1, experienceLimit: 100 }, nextRealm: null, experience: 120, requiredExp: 100, materials: null, canBreak: false, message: '暂无下一层' }, promotion: { currentRealm: { id: 1, name: '炼气一层', level: 1, stageLevel: 1, experienceLimit: 100 }, nextRealm: null, stageLevel: 1, experience: 120, requiredExp: 100, materials: [], canPromote: false, hasTribulation: false, message: '未满足条件' } }, check: d => { assert.equal(d.breakthrough.canBreak, false); assert.equal(d.playerId, 7); assert.equal('nextRealm' in d.breakthrough, false); } },
  { action: 'get_spirit_root', path: 'spirit-root', data: { granted: false, canFeed: false, canPromote: false, meditationActive: false, title: '', qualityName: '', nextQualityName: '', requiredRealmName: '', message: '未获得', quality: 0, cultivation: 0, stagePoints: 0, stageTarget: 0, overflow: 0, bonusPercent: 0, nextBonusPercent: 0, activeMeditationBonusPercent: 0 }, check: d => { assert.equal(d.granted, false); assert.equal(d.message, '未获得'); } },
  { action: 'get_spirit_root_materials', path: 'spirit-root/materials', data: [{ itemId: 5, points: 10, quantity: 2, name: '灵药', seedName: '种子', locked: true, seedAvailable: false, sources: ['秘境'], sourceDetails: [{ dungeonId: 1, name: '秘境', realmLimit: '炼气' }], seedSources: [] }], check: d => { assert.equal(d[0].quantity, 2); assert.equal(d[0].locked, true); assert.equal(d[0].seedAvailable, false); } },
  { action: 'get_world_boss', path: 'world-boss/info-query', data: boss, check: d => { assert.equal(d.remainingAttempts, '3'); assert.equal('playerRank' in d, false); assert.equal(d.canChallenge, false); } },
  { action: 'get_storyline_chapters', path: 'storyline/catalog', input: { page: 2 }, data: chapters, check: d => { assert.equal(d.overview.currentPage, 2); assert.equal(d.mentalValue, 12.5); assert.equal(d.overview.chapters[0].name, '山门'); assert.equal(d.canUseMeridian, false); assert.equal(d.canUseSecondLayerFeature, false); } },
  { action: 'get_storyline_chapter', path: 'storyline/catalog', input: { chapterNumber: 2 }, data: detail, check: d => assert.equal(d.detail.status, 'LOCKED') },
  { action: 'get_storyline_chapter', path: 'storyline/catalog', input: { chapterNumber: 2 }, data: { ...detail, canUseMeridian: true, detail: { ...detail.detail, status: 'OK', stages: [{ id: 3, stageNumber: 1, spiritCost: 2, expReward: 10, spiritStoneReward: 5, bestStars: 3, dailyUsed: 1, dailyLimit: 10, maxSweepTimes: 9, stageLabel: '第一关', monsterDisplayName: '妖兽', monsterName: null, rewardText: '奖励', starsDisplay: '三星', isElite: false, canSweep: true, showBulkSweep: true, canMatch: false, drops: [] }] } }, check: d => { assert.equal(d.canUseMeridian, true); assert.equal(d.detail.stages[0].showBulkSweep, true); assert.equal('monsterName' in d.detail.stages[0], false); } },
  { action: 'get_guild', path: 'guild/home', data: { hasGuild: false, access: { canCreateOrApplyGuild: false }, membership: null, guild: null, unlockLevels: { shop: null, viceLeader: null, elder: null }, pendingApplications: 0, storyline: { initialized: false, allCleared: false, stageIndex: null } }, check: d => { assert.equal(d.hasGuild, false); assert.equal('guild' in d, false); } },
  { action: 'get_tasks', path: 'task-panel/view', data: { defaultTabKey: 'checkin', tabs: ['checkin','activity','cultivation','dungeon','guild','event','auto'].map(tabKey => ({ tabKey, tabName: tabKey, visible: true, hasActionable: tabKey === 'checkin', items: tabKey === 'checkin' ? [{ label: '签到', statusText: '可签到', status: 'ACTIONABLE', priority: 10, visible: true, command: '/签到' }] : [] })) }, check: d => assert.equal(d.tabs[0].items[0].status, 'ACTIONABLE') },
  { action: 'get_cave', path: 'cave/view', data: { plots: [], maxPlots: 4, cultivatedCount: 0, plantedCount: 0, matureCount: 0, abnormalCount: 0, auraScore: 0, auraLevel: '平常', auraLabel: '平常', activeFormations: [], stasisFormation: null }, check: d => assert.deepEqual(d.plots, []) },
  { action: 'get_cave', path: 'cave/view', data: { petCareCapacity: 2, batchActions: { canAccelerate: true, canRipen: false }, plots: [{ plotIndex: 2, plotState: 'cultivated', fieldGrade: 1, seedName: '灵种', seedMatureHours: 12, seedStageSplit: '2:3:5', cropName: '灵植', baseYield: 3, expReward: 4, abnormalFlags: 0, abnormalStateCount: 0, isMature: false, plantedAt: null, matureAt: '2026-12-01T12:00:00Z', remainingSeconds: 7200, title: '灵田', detail: '成长中', capabilities: [{ kind: 'accelerate' }] }], maxPlots: 4, cultivationCostText: '开垦需要材料', cultivatedCount: 1, plantedCount: 1, matureCount: 0, abnormalCount: 0, auraScore: 0, auraLevel: '平常', auraLabel: '平常', activeFormations: [], stasisFormation: { name: '时停阵', remainingText: '剩余时间' } }, check: d => { assert.equal(d.petCareCapacity, 2); assert.deepEqual(d.batchActions, { canAccelerate: true, canRipen: false }); assert.equal(d.cultivationCostText, '开垦需要材料'); assert.equal(d.plots[0].seedMatureHours, 12); assert.equal(d.plots[0].seedStageSplit, '2:3:5'); assert.deepEqual(d.stasisFormation, { name: '时停阵', remainingText: '剩余时间' }); } },
  { action: 'get_equipped', path: 'equipment/equipped', data: { playerName: null, canUseFifthLayerFeature: false, types: [{ id: 1, name: '武器' }], items: [], slots: [{ type: { id: 1, name: '武器' }, item: null }], sets: [] }, check: d => { assert.equal(d.slots[0].type.name, '武器'); assert.equal('item' in d.slots[0], false); } },
  { action: 'get_equipped', path: 'equipment/equipped', data: { playerName: '修士', canUseFifthLayerFeature: true, types: [], items: [], slots: [], sets: [{ id: 5, name: '剑套', count: 2, effects: [] }, { id: 6, name: '另一套', count: 1, effects: [], recoveryEffects: [] }] }, check: d => { assert.equal('recoveryEffects' in d.sets[0], false); assert.deepEqual(d.sets[1].recoveryEffects, []); } },
  { action: 'get_equipped', path: 'equipment/equipped', data: { playerName: '修士', canUseFifthLayerFeature: true, types: [], items: [], slots: [], sets: [{ id: 5, name: '剑套', count: 2, effects: [{ active: true, effect: { pieces: 2, physicalAttack: 10, magicAttack: 0, physicalDefense: 0, magicDefense: 0, hp: 0, speed: 0, physicalAttackPercent: 0, magicAttackPercent: 0, physicalDefensePercent: 0, magicDefensePercent: 0, hpPercent: 0, speedPercent: 0, critRate: 0, critDamage: 0, antiCritRate: 0, hitRate: 0, dodgeRate: 0, normalAttackCritRate: 0, skillCritRate: 0, ultimateCritRate: 0, allSkillCritRate: 0 } }], recoveryEffects: [] }] }, check: d => { assert.equal(d.sets[0].count, 2); assert.equal(d.sets[0].effects[0].active, true); assert.equal(d.sets[0].effects[0].effect.physicalAttack, 10); } },
  { action: 'get_learned_books', path: 'skill-books/learned', input: { visibility: 'hidden', page: 2 }, data: { items: [], inUseBooks: [], pageSize: 5, total: 0, totalPages: 0, currentPage: 2, proficiencyPoints: 5, canUseFifthLayerFeature: false }, check: d => { assert.equal(d.currentPage, 2); assert.equal(d.proficiencyPoints, 5); } },
  { action: 'get_learned_books', path: 'skill-books/learned', input: { visibility: 'visible', page: 1 }, data: { items: [learnedBook], inUseBooks: [learnedBook], pageSize: 5, total: 1, totalPages: 1, currentPage: 1, proficiencyPoints: 5, canUseFifthLayerFeature: true }, check: d => { assert.equal(d.items[0].canHide, false); assert.equal(d.items[0].canReset, true); assert.equal(d.items[0].physicalAttack, 3); assert.equal(d.items[0].maxPhysicalAttack, 8); assert.equal(d.inUseBooks[0].id, 4); } },
  { action: 'get_dungeons', path: 'dungeons/catalog', input: { page: 2 }, data: { mentalValue: 10, inTeam: false, realmLevel: 1, realmStageLevel: 1, canUseMeridian: false, canMatchDungeon: false, currentPage: 2, totalPages: 2, total: 6, items: [{ id: 1, name: '秘境', isSingle: true, hasCleared: false, spiritCost: 2, freeLimit: 1, freeRemaining: 1, minRealmName: null, maxRealmName: null }] }, check: d => assert.equal(d.items[0].freeRemaining, 1) },
  { action: 'get_emails', path: 'emails', data: { total: 1, hasClaimable: true, hasDeletable: false, list: [{ id: 7, name: '奖励', subtitle: '', data: '未领取', goods: [{ itemId: 4, name: '灵草', category: 'material', quantity: 2 }], state: 0, canClaim: true, canDelete: false }] }, check: d => { assert.equal(d.list[0]['email.id'], 7); assert.equal(d.list[0]['email.goods'][0].quantity, 2); } },
  { action: 'get_checkin_status', path: 'check-ins/status', data: { asOf: '2026-10-27', daily: { available: true, signed: false, accumulatedDays: 2 }, newcomer: { eligible: false, available: false, signed: false, accumulatedDays: 0, expiresOn: '', expiresAt: '' }, guild: { joined: false, available: false, signed: false }, celestial: { available: false, signedSlotIds: [], availableSlotIds: [], enabledSlots: [], nextAvailableAt: null } }, check: d => assert.equal(d.daily.available, true) },
  { action: 'get_shop_products', path: 'shop/products', input: { shopCode: 'common', page: 2 }, data: { page: 2, totalPages: 2, total: 6, access: { visibleShopCodes: ['common'], deniedReason: null }, products: [{ productId: 5, quantity: 1, used: 0, limit: 3, remaining: 3, priceAmount: 50, secondaryPriceAmount: null, discountPriceAmount: null, shopCode: 'common', name: '丹药', category: 'prop', priceCurrencyCode: 'spiritStone', priceCurrencyName: '灵石', secondaryPriceCurrencyCode: null, secondaryPriceCurrencyName: null, limitPeriod: 'daily', limitPeriodName: '每日', lockReason: null, nextPurchaseAt: null, unlocked: true }] }, check: d => { assert.equal(d.products[0].priceAmount, 50); assert.equal(d.products[0].priceCurrencyCode, 'spiritStone'); } }
];
for (const entry of cases) {
  for (const broken of [false, true]) test(`${entry.action}: ${broken ? '拒绝损坏响应' : '真实 SDK 查询与结果语义'}`, async t => {
    const app = createTestApp({ config: { 'qq-bot': { app_id: '123' }, 'xiuxian-game': { backend } } });
    t.after(() => app.dispose());
    await app.mount({ expose: gameExpose }, undefined, 'xiuxian-game');
    const paths: string[] = [];
    t.mock.method(axios, 'create', () => ({ request: async (request: any) => {
      const url = new URL(request.url);
      paths.push(url.pathname);
      assert.equal(request.method, 'GET');
      assert.equal(request.headers['x-bid'], 'owner');
      assert.ok(request.signal instanceof AbortSignal);
      const identity = url.pathname === '/api/v1/robot/identity';
      if (!identity) {
        assert.equal(url.pathname, `/api/v1/players/7/${entry.path}`);
        for (const [key, value] of Object.entries(entry.input ?? {})) assert.equal(url.searchParams.get(key), String(value));
      }
      return { status: 200, headers: {}, data: JSON.stringify({ data: identity ? { bid: 'owner', account: { status: 'registered', playerId: 7 } } : broken ? {} : entry.action === 'get_cave' ? {
        access: { canUseCave: true, hasCavePlot: true, realmName: null, lockedMessage: '' }, overview: entry.data
      } : entry.data }) };
    } }));
    const result = await app.invoke(app.events.privateMessage({ platform: 'qq-bot', userId: 'owner' }), () => Expose.create().call(GAME_EXPOSE_PROTOCOL, 'xiuxian-game', entry.action, entry.input ?? {}), 'ai-plugin');
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.messages, []);
    assert.equal(result.value.ok, !broken, JSON.stringify(result.value));
    assert.equal(paths.length, 2);
    if (result.value.ok) entry.check(result.value.data);
  });
}
for (const action of Object.keys(commonQueryActions)) test(`${action}: 关闭与身份参数不可绕过`, async t => {
  const app = createTestApp({ config: { 'qq-bot': { app_id: '123' }, 'xiuxian-game': { backend, expose: { enabled: false } } } });
  t.after(() => app.dispose());
  await app.mount({ expose: gameExpose }, undefined, 'xiuxian-game');
  t.mock.method(axios, 'create', () => { throw new Error('unexpected HTTP'); });
  const taskInputs: Record<string, string> = {
    execute_task_hidden_books: '我的隐藏功法',
    execute_task_learned_books: '我的功法', execute_task_emails: '我的邮件', execute_task_shop: '商店', execute_task_equipped: '我的装备',
    execute_task_meridians: '经络', execute_task_world_boss: '凶兽'
  };
  const input = action === 'get_storyline_chapter' ? { chapterNumber: 1 } : taskInputs[action] ? { taskInput: taskInputs[action] } : {};
  for (const spoof of [false, true]) {
    const result = await app.invoke(app.events.privateMessage({ platform: 'qq-bot', userId: 'owner' }), () => Expose.create().call(GAME_EXPOSE_PROTOCOL, 'xiuxian-game', action, { ...input, ...(spoof ? { uid: 999 } : {}) }), 'ai-plugin');
    assert.equal(result.value.ok, false);
    if (!result.value.ok) assert.equal(result.value.error.code, spoof ? 'INVALID_INPUT' : 'FORBIDDEN');
  }
});
