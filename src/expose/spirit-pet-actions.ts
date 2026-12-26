import { ExposeError, type ExposeValueSchema } from 'alemonjs';
import type { RobotBusinessOperation } from '../api/bot/robot-business';
import { assertMarketMutationResult } from '../api/schemas/market-trade';
import { mutation, observation } from './mutation';
import { boolean, fields, integer, list, object, page, text } from './schema';
import { checkReference, choice, passthrough, positiveId, reference } from './gameplay-contract';
import * as pet from './spirit-pet-schemas';

const empty = object({});
const byPet = object({ petId: positiveId });
const paged = object({ page }, ['page']);
const pageArgs = (i: { page?: number }) => ({ page: i.page ?? 1 });
const kindNames = new Map([
  ['equipment', '装备'],
  ['skill_book', '功法']
]);
const growthNames = new Map([
  ['rebirth', '灵宠强化血脉'],
  ['ascend', '灵宠升阶'],
  ['extend-life', '灵宠延寿'],
  ['revive', '灵宠复活']
]);
const eventIds = object({ eventIds: { type: 'array', minItems: 1, maxItems: 30, items: positiveId } });
const claimed = object({ encounters: pet.encounters });
const equipped = object({ loadout: pet.loadoutQuote });
const byRef = object({ confirmationRef: reference });

function withPetReference(operation: RobotBusinessOperation, command: string, kind: string, output: ExposeValueSchema, description: string) {
  return mutation<{ confirmationRef: string }>(
    description,
    operation,
    byRef,
    output,
    i => '/' + command + ' ' + i.confirmationRef,
    passthrough,
    i => i,
    i => checkReference(i.confirmationRef, kind)
  );
}

export const spiritPetActions = {
  get_spirit_pet_ranking: observation<{ page?: number }>(
    '灵宠战力榜。',
    'leaderboard.spirit-pet-power',
    paged,
    object({
      page,
      totalPages: integer,
      total: integer,
      items: list(object({ rank: integer, species: text, realm: text, owner: text, power: integer }))
    }),
    i => '/灵宠战力榜 ' + (i.page ?? 1),
    passthrough,
    pageArgs
  ),
  get_spirit_pet_profession: observation('灵宠师等级、经验和扩建条件。', 'spirit-pet.profession', empty, pet.profession, () => '/灵宠师', passthrough),
  get_spirit_pet_pasture: observation('灵宠山饲养位、出战状态和照看容量。', 'spirit-pet.pasture', empty, pet.pasture, () => '/灵宠山', passthrough),
  get_spirit_pet_bestiary: observation('万灵图点亮、秘境来源及生命加成基点。', 'spirit-pet.bestiary', empty, pet.bestiary, () => '/万灵图', passthrough),
  get_spirit_pets: observation<{ state?: string; page?: number }>(
    '我的灵宠，按全部、灵宠山或已上架筛选。',
    'spirit-pet.collection',
    object({ state: choice('all', 'pasture', 'listed'), page }, ['state', 'page']),
    pet.petPage,
    i => `/我的灵宠 ${i.state === 'listed' ? '已上架' : i.state === 'pasture' ? '灵宠山' : '全部'} ${i.page ?? 1}`,
    passthrough,
    i => ({ state: i.state === 'all' ? '' : (i.state ?? ''), ...pageArgs(i) })
  ),
  get_spirit_pet_detail: observation<{ petId: number }>(
    '灵宠详情、寿命、境界、血脉、亲密度和可执行操作。',
    'spirit-pet.detail',
    byPet,
    pet.pet,
    i => '/灵宠详情 ' + i.petId,
    passthrough
  ),
  get_spirit_pet_storage: observation<{ page?: number }>(
    '灵宠山待入住列表。',
    'spirit-pet.storage',
    paged,
    pet.petPage,
    i => '/灵宠山 新增 ' + (i.page ?? 1),
    passthrough,
    pageArgs
  ),
  get_spirit_pet_history: observation<{ page?: number }>(
    '查询灵宠历史。',
    'spirit-pet.history',
    paged,
    pet.petPage,
    i => '/灵宠历史 ' + (i.page ?? 1),
    passthrough,
    pageArgs
  ),
  select_spirit_pet: mutation<{ petId: number }>(
    '按玩家指定灵宠出战，明确取消时传 0。',
    'spirit-pet.select',
    object({ petId: { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER } }),
    object({ pasture: pet.pasture, selection: pet.selection }, ['selection']),
    i => '/灵宠出战 ' + (i.petId || '取消'),
    passthrough
  ),
  play_with_spirit_pet: mutation<{ petId: number }>(
    '与指定灵宠玩耍，返回亲密度变化及下次时间。',
    'spirit-pet.play',
    byPet,
    object({ play: object({ affection: integer, added: integer, nextPlayAt: text, stage: text, canName: boolean }, ['nextPlayAt']) }),
    i => '/灵宠玩耍 ' + i.petId,
    passthrough
  ),
  move_spirit_pet_in: mutation<{ petId: number }>(
    '指定灵宠入住灵宠山，不自动移出其他灵宠。',
    'spirit-pet.move',
    byPet,
    object({ pasture: pet.pasture }),
    i => `/灵宠迁移 ${i.petId} 入住`,
    passthrough,
    i => ({ ...i, intoPasture: true })
  ),
  preview_spirit_pet_move_out: mutation<{ petId: number }>(
    '预览移出灵宠山。',
    'spirit-pet.move-out-preview',
    byPet,
    object({ pet: pet.replacementPet, confirmationRef: text }),
    i => `/灵宠迁移 ${i.petId} 移出`,
    passthrough
  ),
  confirm_spirit_pet_move_out: withPetReference(
    'spirit-pet.move-out-confirm',
    '确认灵宠移出',
    'po',
    object({ moveOut: pet.replacementPet }),
    '玩家确认后按原引用移出灵宠。'
  ),
  get_spirit_pet_replacements: observation<{ petId: number; page?: number }>(
    '查询待入住灵宠可替换的饲养位，不代选。',
    'spirit-pet.replacement-options',
    object({ petId: positiveId, page }, ['page']),
    pet.replacementOptions,
    i => `/灵宠山替换 ${i.petId} ${i.page ?? 1}`,
    passthrough,
    i => ({ petId: i.petId, ...pageArgs(i) })
  ),
  preview_spirit_pet_replacement: mutation<{ incomingId: number; outgoingId: number }>(
    '预览玩家指定的入住与移出对象。',
    'spirit-pet.replacement-preview',
    object({ incomingId: positiveId, outgoingId: positiveId }),
    pet.replacement,
    i => `/预览灵宠山替换 ${i.incomingId} ${i.outgoingId}`,
    passthrough
  ),
  confirm_spirit_pet_replacement: withPetReference(
    'spirit-pet.replacement-confirm',
    '确认灵宠山替换',
    'pr',
    object({ replacement: pet.replacement }),
    '玩家确认后按原引用替换饲养位。'
  ),
  get_spirit_pet_encounters: observation<{ page?: number; batchId?: number }>(
    '查看秘境灵宠事件，可按扫荡批次查询。',
    'spirit-pet.encounter-page',
    object({ page, batchId: positiveId }, ['page', 'batchId']),
    pet.eventPage,
    i => '/秘境灵宠事件 ' + (i.batchId ? '批次 ' + i.batchId + ' ' : '') + (i.page ?? 1),
    passthrough,
    i => ({ batchId: i.batchId ?? 0, ...pageArgs(i) })
  ),
  get_spirit_pet_encounter: observation<{ eventId: number }>(
    '查看单条秘境灵宠事件。',
    'spirit-pet.encounter-page',
    object({ eventId: positiveId }),
    pet.eventPage,
    i => '/秘境灵宠事件 查看 ' + i.eventId,
    passthrough
  ),
  claim_spirit_pet_encounters: mutation<{ eventIds: number[] }>(
    '按明确的事件编号收取灵宠，逐条核对 state。',
    'spirit-pet.claim',
    eventIds,
    claimed,
    i => '/收取灵宠事件 ' + i.eventIds.join(' '),
    passthrough
  ),
  claim_spirit_pet_page: withPetReference('spirit-pet.claim-page', '收取本页灵宠', 'se', claimed, '用原页 claimRef 收取该页灵宠，逐条核对结果。'),
  preview_abandon_spirit_pets: mutation<{ eventIds: number[] }>(
    '预览将永久放弃的灵宠事件。',
    'spirit-pet.abandon-preview',
    eventIds,
    object({ encounters: pet.encounters, confirmationRef: text }),
    i => '/放弃灵宠事件 ' + i.eventIds.join(' '),
    passthrough
  ),
  confirm_abandon_spirit_pets: withPetReference('spirit-pet.abandon-confirm', '确认放弃灵宠', 'sa', claimed, '仅在玩家明确确认永久放弃后执行。'),
  preview_spirit_pet_growth: mutation<{ petId: number; kind: string }>(
    '预览强化血脉、升阶、延寿或复活的材料、效果和成功率。',
    'spirit-pet.growth-preview',
    object({ petId: positiveId, kind: choice(...growthNames.keys()) }),
    pet.growth,
    i => `/${growthNames.get(i.kind)} ${i.petId}`,
    passthrough
  ),
  confirm_spirit_pet_growth: withPetReference(
    'spirit-pet.growth-confirm',
    '确认灵宠进阶',
    'sp',
    object(
      {
        pet: object({ id: integer, bloodline: integer }),
        displayName: text,
        growth: pet.growth,
        enhancement: object({ succeeded: boolean, level: integer, failureCount: integer, attemptsUntilGuarantee: integer }, ['attemptsUntilGuarantee'])
      },
      ['displayName', 'growth', 'enhancement']
    ),
    '玩家确认原养成报价后执行，按 enhancement.succeeded 核对强化成败。'
  ),
  get_spirit_pet_training_options: observation<{ petId: number; kind: string; page?: number }>(
    '查询指定灵宠的喂养材料或未入山的吞噬候选及详情。',
    'spirit-pet.training-options',
    object({ petId: positiveId, kind: choice('feed', 'devour'), page }, ['page']),
    pet.trainingOptions,
    i => `/灵宠培养 ${i.petId} ${i.kind === 'feed' ? '喂养' : '吞噬'} ${i.page ?? 1}`,
    passthrough,
    i => ({ ...i, ...pageArgs(i) })
  ),
  preview_spirit_pet_feed: mutation<{ petId: number; feeds: { itemId: number; quantity: number }[] }>(
    '预览指定灵宠与有序喂养材料，最多八组。',
    'spirit-pet.training-preview',
    object({
      petId: positiveId,
      feeds: { type: 'array', minItems: 1, maxItems: 8, items: object({ itemId: positiveId, quantity: positiveId }) }
    }),
    pet.training,
    i => `/灵宠喂养 ${i.petId} ${i.feeds.map(f => f.itemId + ' ' + f.quantity).join(' ')}`,
    passthrough,
    i => ({ ...i, kind: 'feed' })
  ),
  preview_spirit_pet_devour: mutation<{ petId: number; materialPetId: number; clearMaterialSelection?: boolean }>(
    '预览吞噬。只能选择未入山的材料灵宠，确认后该灵宠将永久消失。',
    'spirit-pet.training-preview',
    object({ petId: positiveId, materialPetId: positiveId, clearMaterialSelection: boolean }, ['clearMaterialSelection']),
    pet.training,
    i => `/灵宠吞噬 ${i.petId} ${i.materialPetId}${i.clearMaterialSelection ? ' 解除出战' : ''}`,
    passthrough,
    i => ({ ...i, kind: 'devour' })
  ),
  preview_spirit_pet_breakthrough: mutation<{ petId: number }>(
    '预览灵宠突破，检查突破后能否出战。',
    'spirit-pet.training-preview',
    byPet,
    pet.training,
    i => '/灵宠突破 ' + i.petId,
    passthrough,
    i => ({ ...i, kind: 'breakthrough' })
  ),
  preview_spirit_pet_expansion: mutation(
    '预览灵宠山扩建费用与容量。',
    'spirit-pet.training-preview',
    empty,
    pet.training,
    () => '/扩建灵宠山',
    passthrough,
    () => ({ kind: 'expand' })
  ),
  get_spirit_pet_feed_plan: observation('查看已有喂养方案。', 'spirit-pet.feed-plan', empty, pet.plan, () => '/喂养方案', passthrough),
  save_spirit_pet_feed_plan: withPetReference('spirit-pet.feed-plan-save', '保存喂养方案', 'st', pet.plan, '按玩家要求从原喂养预览保存方案，不执行喂养。'),
  preview_spirit_pet_feed_plan: mutation<{ petId: number }>(
    '预览按方案喂养。',
    'spirit-pet.feed-plan-preview',
    byPet,
    pet.training,
    i => '/按方案喂养 ' + i.petId,
    passthrough
  ),
  confirm_spirit_pet_training: mutation<{ confirmationRef: string; acknowledgeOverRealm?: boolean }>(
    '玩家确认原培养预览后执行。仅玩家明确接受突破后无法出战时传 acknowledgeOverRealm=true。',
    'spirit-pet.training-confirm',
    object({ confirmationRef: reference, acknowledgeOverRealm: boolean }, ['acknowledgeOverRealm']),
    object({ training: pet.training, professionExperienceGained: integer }, ['professionExperienceGained']),
    i => '/确认灵宠培养 ' + i.confirmationRef + (i.acknowledgeOverRealm ? ' 越境' : ''),
    passthrough,
    i => i,
    i => checkReference(i.confirmationRef, 'st')
  ),
  get_spirit_pet_battle_panel: observation(
    '查看战宠面板、属性与出战限制。',
    'spirit-pet.loadout-overview',
    empty,
    pet.battlePanel,
    () => '/战宠',
    passthrough,
    () => ({ panel: true })
  ),
  get_spirit_pet_loadout: observation('当前灵宠配装及生效状态。', 'spirit-pet.loadout-overview', empty, pet.loadout, () => '/灵宠配装', passthrough),
  get_spirit_pet_loadout_candidates: observation<{ kind: string; page?: number }>(
    '查询灵宠可配装备或功法。',
    'spirit-pet.loadout-candidates',
    object({ kind: choice(...kindNames.keys()), page }, ['page']),
    pet.candidates,
    i => `/灵宠选装 ${kindNames.get(i.kind)} ${i.page ?? 1}`,
    passthrough,
    i => ({ ...i, ...pageArgs(i) })
  ),
  begin_spirit_pet_loadout: mutation<{ kind: string; assetId: number }>(
    '配置指定装备或功法。返回 loadout.confirmationRef 时仅为预览，需展示替换和主角卸下影响。',
    'spirit-pet.loadout-begin',
    object({ kind: choice(...kindNames.keys()), assetId: positiveId }),
    object({ loadout: pet.loadoutQuote, confirmationRef: text }, ['confirmationRef']),
    i => `/配置灵宠装备 ${kindNames.get(i.kind)} ${i.assetId}`,
    data => {
      const { loadout } = data as { loadout: { confirmationRef?: string } };

      return { loadout, confirmationRef: loadout.confirmationRef };
    }
  ),
  confirm_spirit_pet_loadout: withPetReference('spirit-pet.loadout-confirm', '确认灵宠配装', 'sl', equipped, '玩家确认后用原引用完成配装。'),
  clear_spirit_pet_loadout: mutation<{ slot: string; assetId: number }>(
    '解除指定槽位的原资产配置。',
    'spirit-pet.loadout-clear',
    object({ slot: { type: 'string', minLength: 1, maxLength: 26 }, assetId: positiveId }),
    equipped,
    i => `/解除灵宠配置 ${i.slot} ${i.assetId}`,
    passthrough,
    i => i,
    i => {
      if (!/^(?:equipment:[1-9]\d{0,15}|battle|passive|divine)$/.test(i.slot)) {
        throw new ExposeError('INVALID_INPUT', '请使用灵宠配装返回的槽位');
      }
    }
  ),
  get_sellable_spirit_pets: observation<{ page?: number }>(
    '查询可在珍宝楼上架的本人灵宠。',
    'spirit-pet.market-sellable',
    paged,
    pet.petPage,
    i => '/交易上架 灵宠 列表 ' + (i.page ?? 1),
    passthrough,
    pageArgs
  ),
  preview_spirit_pet_listing: mutation<{ petId: number; price: number }>(
    '预览灵宠上架，展示灵晶售价、手续费、实收和离山影响。',
    'spirit-pet.market-listing-preview',
    object({ petId: positiveId, price: positiveId }),
    pet.listing,
    i => `/交易上架 灵宠 ${i.petId} ${i.price}`,
    passthrough
  ),
  confirm_spirit_pet_listing: mutation<{ confirmationRef: string }>(
    '玩家确认报价后用原引用上架灵宠。',
    'spirit-pet.market-listing-confirm',
    byRef,
    object({ listingId: integer, message: text, itemName: text, lockedUntil: text, ...fields(integer, 'quantity totalPrice feeAmount spiritPetId') }, [
      'itemName',
      'lockedUntil',
      'quantity',
      'totalPrice',
      'feeAmount',
      'spiritPetId'
    ]),
    i => '/确认灵宠上架 ' + i.confirmationRef,
    data => {
      assertMarketMutationResult(data, '灵宠上架回执不完整');

      return data;
    },
    i => i,
    i => checkReference(i.confirmationRef, 'sm')
  ),
  cancel_spirit_pet_preview: mutation<{ confirmationRef: string }>(
    '取消原灵宠预览并核对是否已经执行。',
    'spirit-pet.preview-exit',
    byRef,
    object({ state: text, kind: text, petId: integer }, ['petId']),
    i => '/取消灵宠预览 ' + i.confirmationRef,
    passthrough,
    i => i,
    i => checkReference(i.confirmationRef, 'po', 'pr', 'sp', 'st', 'sl', 'sa', 'sm')
  )
};
