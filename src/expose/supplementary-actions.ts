import { parseStorageSearch } from '../response/storage/newBag/search/contract';
import { parseRobotGuildDissolve } from '../api/bot/guild-leadership-end-robot-query';
import { isSearchReference } from '../utils/searchReference';
import { ExposeError } from 'alemonjs';
import { parseBackendPublicPlayerLoadout } from '../api/bot/public-player-loadout-query';
import { parseBattlePowerComparison } from '../api/bot/battle-power-comparison';
import { parseRobotCompanionBreakup } from '../api/bot/companion-actions-robot';
import { parseRobotMarketFishDetail } from '../api/bot/market-robot-query';
import { parseTreasureCatalog, parseTreasureMerchant, parseTreasureMerchantExchange } from '../api/bot/treasures';
import { parsePeriodicPackReset, validPeriodicPackResetReference, type RechargePackPeriod } from '../api/bot/recharge-periodic-packs';
import { mutation, observation, replySchema } from './mutation';
import { checkReference, choice, passthrough, positiveId, reference } from './gameplay-contract';
import { boolean, fields, integer, list, number, object, text } from './schema';

const target = object({ targetUid: positiveId });
const player = object({ uid: integer, name: text, realm: text, power: number });
const rowFields = { label: text, ...fields(number, 'self target delta selfShare targetShare'), unit: text };
const row = object(rowFields, ['unit']);
const report = {
  self: player,
  target: player,
  powerDelta: number,
  panel: list(row),
  sources: list(row),
  matchup: list(row),
  training: list(row),
  drivers: list(object({ ...rowFields, facts: list(row) }, ['unit'])),
  swaps: list(object({ label: text, powerDelta: number }))
};
const equipment = object({
  ...fields(text, 'slot name grade set'),
  stats: list(object({ label: text, value: number, percent: boolean }))
});
const loadout = object(
  {
    equipment: list(equipment),
    skillBooks: list(object({ ...fields(text, 'slot name grade'), cost: number, cooldown: number })),
    soulArtifact: object({ ...fields(text, 'name grade category positioning description'), level: number })
  },
  ['soulArtifact']
);
const product = object(
  {
    ...fields(text, 'sku name kind period periodKey unavailableReason'),
    ...fields(integer, 'rarity unitPrice limit purchased remaining maxQuantity tier nextUnitPrice'),
    available: boolean
  },
  ['limit', 'remaining', 'tier', 'nextUnitPrice']
);
const reward = object(
  {
    ...fields(integer, 'treasureId rarity quantity autoSynthesized fragmentsRemaining pullIndex'),
    kind: text,
    name: text,
    newlyOwned: boolean,
    forcedComplete: boolean
  },
  ['fragmentsRemaining', 'pullIndex']
);
const period = choice('weekly', 'monthly');

function resetPack(mode: 'preview' | 'confirm') {
  const preview = mode === 'preview';

  return mutation<{ period: RechargePackPeriod; reference?: string }>(
    preview ? '私聊预览重置周或月礼包购买额度，不下单。' : '仅在玩家确认重置对应周期购买额度后用原引用执行，不下单。',
    'recharge.periodic-pack-reset',
    preview ? object({ period }) : object({ period, reference }),
    object(fields(text, preview ? 'mode periodStart periodEnd reference' : 'mode periodStart periodEnd resetAt')),
    i => `/充值 ${i.period === 'weekly' ? '周礼包' : '月礼包'} ${preview ? '重置' : '确认重置 ' + i.reference}`,
    (data, i) => parsePeriodicPackReset(data, i.period, mode),
    (i, e) => {
      if (e.name !== 'private.message.create' || e.isPrivate === false || e.IsPrivate === false || e.Target?.scope === 'group') {
        throw new ExposeError('FORBIDDEN', '礼包重置仅限私聊');
      }
      if (!preview && !validPeriodicPackResetReference(i.reference ?? '')) {
        throw new ExposeError('INVALID_INPUT', '请提供原礼包重置引用');
      }

      return { ...i, mode, private: true };
    }
  );
}

const treasureAttributes = object(fields(number, 'physicalAttack magicAttack physicalDefense magicDefense hp'));
const searchPage = object(
  {
    items: list(object({ id: integer, speciesId: text, name: text, category: text, subtype: text, quantity: positiveId }, ['speciesId'])),
    page: positiveId,
    totalPages: positiveId,
    total: integer,
    searchReference: text
  },
  ['searchReference']
);

export const supplementaryActions = {
  search_inventory: observation<{ keyword: string; page?: number }>(
    '按名称搜索本人储物袋，含渔获。可沿用 searchReference 翻页。',
    'storage.search',
    object({ keyword: { type: 'string', minLength: 1, maxLength: 80 }, page: positiveId }, ['page']),
    searchPage,
    i => `/储物袋 搜索 ${i.keyword} ${i.page ?? 1}`,
    parseStorageSearch,
    i => ({ ...i, page: i.page ?? 1 }),
    i => {
      if (!i.keyword.trim() || /[\r\n]/u.test(i.keyword) || [...i.keyword].length > 80) {
        throw new ExposeError('INVALID_INPUT', '请提供单行物品名称');
      }
    }
  ),
  continue_inventory_search: observation<{ searchReference: string; page: number }>(
    '按原储物袋搜索引用继续翻页。',
    'storage.search',
    object({ searchReference: { type: 'string', minLength: 24, maxLength: 24 }, page: positiveId }),
    searchPage,
    i => `/储物袋 搜索续 ${i.searchReference} ${i.page}`,
    parseStorageSearch,
    i => i,
    i => {
      if (!isSearchReference(i.searchReference)) {
        throw new ExposeError('INVALID_INPUT', '请使用原搜索引用');
      }
    }
  ),
  get_treasure_catalog: observation(
    '查询上古遗珍宝物图鉴、品质、基础属性、每级成长和阶段效果。',
    'treasures.catalog',
    object({}),
    list(
      object({
        id: integer,
        name: text,
        rarity: integer,
        rarityName: text,
        baseAttributes: treasureAttributes,
        perLevelAttributes: treasureAttributes,
        basePercentAttributes: treasureAttributes,
        effectDescription: text,
        stageValues: list(text),
        maxGrade: integer,
        weight: number
      })
    ),
    () => '/上古遗珍 图鉴',
    parseTreasureCatalog
  ),

  request_or_confirm_guild_dissolution: mutation<{ decision: string }>(
    '仅在宗主明确确认解散当前宗门后调用。已有待确认时将立即解散，不能用于查询。confirmation_required 须展示原结果并等玩家在新消息中明确再次确认，禁止自动重复。',
    'guild.dissolve',
    object({ decision: choice('确认解散当前宗门') }),
    object(
      {
        ...fields(text, 'outcome message guildName'),
        ...fields(integer, 'guildId memberCount refundPerMember confirmationExpiresInSeconds'),
        confirmationRequired: boolean
      },
      ['confirmationExpiresInSeconds']
    ),
    () => '/解散宗门',
    parseRobotGuildDissolve,
    () => ({})
  ),

  get_public_player_loadout: observation<{ targetUid: number }>(
    '按游戏 UID 查看公开配装，尊重资料隐藏设置。',
    'profile.loadout',
    target,
    object({ hideProfile: boolean, profile: object({ uid: integer, ...fields(text, 'name activeTitle realmName') }), loadout }, ['profile', 'loadout']),
    i => '/查看配装 ' + i.targetUid,
    (data, i) => {
      const parsed = parseBackendPublicPlayerLoadout(data);

      if (parsed.profile && parsed.profile.uid !== i.targetUid) {
        throw new Error('配装目标不匹配');
      }

      return parsed;
    },
    i => ({ target: { uid: i.targetUid } })
  ),
  compare_battle_power: observation<{ targetUid: number }>(
    '与指定 UID 战力对比，只有 ready 表示报告可用。',
    'profile.powerComparison',
    target,
    object({ status: text, ...report }, Object.keys(report)),
    i => '/战力对比 ' + i.targetUid,
    (data, i, uid) => {
      const parsed = parseBattlePowerComparison(data);

      if (parsed.status === 'ready' && (parsed.self.uid !== uid || parsed.target.uid !== i.targetUid)) {
        throw new Error('战力对比目标不匹配');
      }

      return parsed;
    },
    i => ({ target: { uid: i.targetUid } })
  ),
  get_market_fish_detail: observation<{ listingId: number }>(
    '按珍宝楼挂单编号查看鱼类详情。',
    'market.fish-detail',
    object({ listingId: positiveId }),
    object({ ...fields(text, 'itemName catchId fishRealmName currencyName sellerName'), weightG: integer, unitPriceAmount: integer }),
    i => '/珍宝楼 查看鱼类 ' + i.listingId,
    (data, i) => parseRobotMarketFishDetail(data, i.listingId)
  ),
  get_treasure_merchant: observation(
    '查询上古遗珍秘宝商人，展示仙蕴、原价、阶梯单价和限购。',
    'treasures.merchant',
    object({}),
    object({
      ...fields(text, 'rulesVersion poolVersion weekStart weekEnd monthStart monthEnd'),
      xianYun: integer,
      products: list(product)
    }),
    () => '/上古遗珍 秘宝商人',
    parseTreasureMerchant
  ),
  exchange_treasure_merchant: mutation<{ productName: string; quantity: number; expectedUnitPrice: number }>(
    '玩家明确确认商品、份数和仙蕴报价后按原单价兑换，价格变化须重新查询。',
    'treasures.merchant-exchange',
    object({
      productName: { type: 'string', minLength: 1, maxLength: 40 },
      quantity: { type: 'integer', minimum: 1, maximum: 1000 },
      expectedUnitPrice: positiveId
    }),
    object({
      operationId: text,
      message: text,
      rewards: list(reward),
      items: list(object({ category: text, id: integer, name: text, quantity: integer }))
    }),
    i => `/上古遗珍 兑换 ${i.productName} 每份${i.expectedUnitPrice}仙蕴 ${i.quantity}`,
    parseTreasureMerchantExchange,
    i => i,
    i => {
      if (!/^\p{Script=Han}+$/u.test(i.productName)) {
        throw new ExposeError('INVALID_INPUT', '请使用秘宝商人返回的商品名');
      }
    }
  ),
  preview_quick_peiyuan: mutation<{ quantity?: number }>(
    '一键服用培元丹，展示原预览。预览可能已经消耗丹药，未确认前不应用属性。',
    'peiyuan.quick',
    object({ quantity: positiveId }, ['quantity']),
    replySchema,
    i => '/一键服用 培元丹' + (i.quantity ? ' ' + i.quantity : ''),
    passthrough,
    i => ({ mode: 'preview', ...(i.quantity ? { quantity: String(i.quantity) } : {}) })
  ),
  decide_quick_peiyuan: mutation<{ reference: string; decision: string }>(
    '按玩家选择确认或取消原一键服用预览。',
    'peiyuan.quick',
    object({ reference, decision: choice('confirm', 'cancel') }),
    replySchema,
    i => `/一键服用 ${i.decision === 'confirm' ? '确认' : '取消'} ${i.reference}`,
    passthrough,
    i => ({ mode: i.decision, reference: i.reference }),
    i => checkReference(i.reference, 'p')
  ),
  preview_companion_breakup: mutation(
    '预览当前道侣解除关系，须向玩家说明恢复需重新结缘。',
    'companion.breakup',
    object({}),
    object({ mode: choice('preview'), partnerName: text }),
    () => '/解除道侣',
    parseRobotCompanionBreakup,
    () => ({ confirmed: false })
  ),
  confirm_companion_breakup: mutation(
    '仅在玩家核对原预览对象并明确确认后解除道侣。',
    'companion.breakup',
    object({}),
    object({ mode: choice('result'), message: text, narrativeText: text }),
    () => '/解除道侣 确认',
    parseRobotCompanionBreakup,
    () => ({ confirmed: true })
  ),
  mark_all_notifications_read: mutation(
    '玩家明确要求后将本人通知全部标为已读，返回实际数量。',
    'notifications.mark-all-read',
    object({}),
    object({ count: { type: 'integer', minimum: 0 } }),
    () => '/一键通知已读',
    passthrough
  ),
  preview_periodic_pack_reset: resetPack('preview'),
  confirm_periodic_pack_reset: resetPack('confirm')
};
