import { BackendAPIError } from './client';

export const mythicDispersionRulesVersion = 'treasure-v11-mythic-dispersion-20261108';
export const isActualExplorationPityRulesVersion = (value: unknown) => value === 'treasure-v10-exploration-pity-20261029' || value === mythicDispersionRulesVersion;

function invalid(): never {
  throw new BackendAPIError('宝物业务响应不完整', 'SDK_INVALID_RESPONSE');
}
function row(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return invalid();
  }

  return value as Record<string, unknown>;
}
function text(value: unknown): string {
  if (typeof value !== 'string') {
    return invalid();
  }

  return value;
}
function number(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return invalid();
  }

  return value;
}
function integer(value: unknown): number {
  const result = number(value);

  if (!Number.isSafeInteger(result)) {
    return invalid();
  }

  return result;
}
function bool(value: unknown): boolean {
  if (typeof value !== 'boolean') {
    return invalid();
  }

  return value;
}
function array<T>(value: unknown, parse: (v: unknown) => T): T[] {
  if (!Array.isArray(value)) {
    return invalid();
  }

  return value.map(parse);
}
function date(value: unknown): string {
  const result = text(value);

  if (!Number.isFinite(Date.parse(result))) {
    return invalid();
  }

  return result;
}
function nullableDate(value: unknown): string | null {
  return value === null ? null : date(value);
}
export const treasureAttributeNames = {
  physicalAttack: '物攻',
  magicAttack: '法攻',
  physicalDefense: '物防',
  magicDefense: '法防',
  hp: '生命'
} as const;
function attributes(value: unknown) {
  const item = row(value);

  return {
    physicalAttack: number(item.physicalAttack),
    magicAttack: number(item.magicAttack),
    physicalDefense: number(item.physicalDefense),
    magicDefense: number(item.magicDefense),
    hp: number(item.hp)
  };
}
function rarity(value: unknown): number {
  const result = integer(value);

  if (result < 1 || result > 6) {
    return invalid();
  }

  return result;
}
function definition(value: unknown) {
  const item = row(value);

  return {
    id: integer(item.id),
    name: text(item.name),
    rarity: rarity(item.rarity),
    rarityName: text(item.rarityName),
    baseAttributes: attributes(item.baseAttributes),
    perLevelAttributes: attributes(item.perLevelAttributes),
    basePercentAttributes: attributes(item.basePercentAttributes),
    effectDescription: text(item.effectDescription),
    stageValues: array(item.stageValues, text),
    maxGrade: integer(item.maxGrade),
    weight: number(item.weight)
  };
}
function promotion(value: unknown) {
  if (value === null) {
    return null;
  }
  const item = row(value);

  return { duplicates: integer(item.duplicates), xianYun: integer(item.xianYun), requirements: array(item.requirements, text) };
}
const promotionRequirementTypes = ['level', 'activated', 'pureYang', 'immortal', 'duplicates', 'xianYun', 'experience', 'unowned'] as const;
const promotionRecoveryPaths = ['relics', 'collection', 'realm', 'upgrade', 'experience', 'decomposition'] as const;

function promotionRequirement(value: unknown) {
  const item = row(value);
  const type = promotionRequirementTypes.find(type => type === item.type);

  if (!type) {
    return invalid();
  }

  return { type, required: integer(item.required), available: integer(item.available), missing: integer(item.missing) };
}

function promotionProgress(value: unknown) {
  const item = row(value);

  return { targetGradeName: text(item.targetGradeName), requirements: array(item.requirements, promotionRequirement) };
}

function upgradeProgress(value: unknown) {
  const item = row(value);
  const targetLevel = integer(item.targetLevel);
  const experience = promotionRequirement(item.experience);

  if (targetLevel < 2 || targetLevel > 110 || experience.type !== 'experience') {
    return invalid();
  }

  return { targetLevel, experience };
}

function cultivationPreview(value: unknown) {
  const item = row(value);
  const grade = integer(item.grade);
  const level = integer(item.level);

  if (grade < 1 || grade > 24 || level < 1) {
    return invalid();
  }

  return {
    grade,
    gradeName: text(item.gradeName),
    level,
    attributes: attributes(item.attributes),
    percentAttributes: attributes(item.percentAttributes)
  };
}
function ownedTreasure(value: unknown) {
  const item = row(value);

  return {
    definition: definition(item.definition),
    owned: bool(item.owned),
    grade: integer(item.grade),
    gradeName: text(item.gradeName),
    level: integer(item.level),
    fragments: integer(item.fragments),
    duplicates: integer(item.duplicates),
    autoDecomposePortions: item.autoDecomposePortions === undefined ? undefined : integer(item.autoDecomposePortions),
    attributes: attributes(item.attributes),
    percentAttributes: attributes(item.percentAttributes),
    currentEffect: text(item.currentEffect),
    nextLevelCost: integer(item.nextLevelCost),
    upgradeProgress: item.upgradeProgress === undefined ? undefined : upgradeProgress(item.upgradeProgress),
    promotion: promotion(item.promotion),
    promotionProgress: item.promotionProgress === undefined ? undefined : promotionProgress(item.promotionProgress),
    canUpgrade: bool(item.canUpgrade),
    canPromote: bool(item.canPromote),
    ...(item.upgradePreview === undefined ? {} : { upgradePreview: cultivationPreview(item.upgradePreview) }),
    ...(item.promotionPreview === undefined ? {} : { promotionPreview: cultivationPreview(item.promotionPreview) })
  };
}
function fortune(value: unknown) {
  const item = row(value);
  const bonus = row(item.bonus);

  return {
    score: number(item.score),
    level: integer(item.level),
    maxLevel: integer(item.maxLevel),
    nextThreshold: item.nextThreshold === null ? null : number(item.nextThreshold),
    bonus: { critRate: number(bonus.critRate), critDamage: number(bonus.critDamage), hitRate: number(bonus.hitRate), dodgeRate: number(bonus.dodgeRate) }
  };
}
function treasureRecords(value: unknown) {
  return array(value, value => {
    const v = row(value);

    return { operationId: text(v.operationId), kind: text(v.kind), createdAt: date(v.createdAt), message: text(v.message) };
  });
}

export function parseTreasureListPage(value: unknown, requested: number, filter?: number) {
  const data = row(value);
  const size = filter === undefined ? 5 : 6;

  if (data.ownedCount === undefined) {
    const overview = parseTreasureOverview(value);
    const owned = overview.items.filter(item => item.owned).sort((a, b) => a.definition.id - b.definition.id);
    const rarities = [...new Set(owned.map(item => item.definition.rarity))].sort((a, b) => a - b);
    const selected = owned.filter(item => filter === undefined || item.definition.rarity === filter);
    const total = Math.max(1, Math.ceil(selected.length / size));
    const current = Math.min(total, requested);
    const items = selected.slice((current - 1) * size, current * size).map(({ definition, gradeName, level }) => ({
      id: definition.id, name: definition.name, rarityName: definition.rarityName, gradeName, level
    }));

    return { ...overview, items, ownedCount: owned.length, rarities, count: selected.length, total, current };
  }

  const ownedCount = integer(data.ownedCount);
  const count = integer(data.count);
  const total = Math.max(1, Math.ceil(count / size));
  const current = integer(data.page);
  const rarities = array(data.rarities, rarity);
  const items = array(data.items, value => {
    const item = row(value);

    return { id: integer(item.id), name: text(item.name), rarityName: text(item.rarityName), gradeName: text(item.gradeName), level: integer(item.level) };
  });

  if (count > ownedCount || current !== Math.min(total, requested) || items.length !== Math.min(size, count - (current - 1) * size)) {
    return invalid();
  }

  return {
    items, ownedCount, rarities, count, total, current,
    experience: integer(data.experience), xianYun: integer(data.xianYun), levelCap: integer(data.levelCap)
  };
}

export type TreasureListPage = ReturnType<typeof parseTreasureListPage>;

export function parseTreasureRecordPage(value: unknown, requested: number) {
  const item = row(value);
  const records = treasureRecords(item.records);
  const size = 5;
  // A server predating the optional header returns the whole recent history.
  const legacy = item.count === undefined && item.page === undefined;
  const count = legacy ? records.length : integer(item.count);
  const total = Math.max(1, Math.ceil(count / size));
  const current = Math.min(total, requested);
  const offset = (current - 1) * size;

  if (!legacy && (integer(item.page) !== current || records.length !== Math.min(size, count - offset))) {
    return invalid();
  }

  return { records: legacy ? records.slice(offset, offset + size) : records, count, current, total };
}

export function parseTreasureFortune(value: unknown) {
  return { fortune: fortune(row(value).fortune) };
}

function decompositionValues(value: unknown) {
  return array(value, value => {
  const v = row(value);

  return { rarity: rarity(v.rarity), bodyXianYun: integer(v.bodyXianYun), fragmentXianYun: integer(v.fragmentXianYun) };
});
}

function panelItem(value: unknown) {
  const item = row(value);
  const d = row(item.definition);

  return { item, d, owned: bool(item.owned), definition: { id: integer(d.id), name: text(d.name) } };
}

export function parseTreasureEffects(value: unknown) {
  return {
    items: array(row(value).items, value => {
      const { item, d, owned, definition } = panelItem(value);

      return {
        owned,
        definition: { ...definition, effectDescription: text(d.effectDescription) },
        currentEffect: text(item.currentEffect),
        attributes: attributes(item.attributes),
        percentAttributes: attributes(item.percentAttributes)
      };
    })
  };
}
export type TreasureEffectsPage = ReturnType<typeof parseTreasureEffects>;

export function parseTreasureStock(value: unknown) {
  const data = row(value);

  return {
    xianYun: integer(data.xianYun),
    decompositionValues: decompositionValues(data.decompositionValues),
    items: array(data.items, value => {
      const { item, d, owned, definition } = panelItem(value);

      return {
        owned,
        definition: { ...definition, rarity: rarity(d.rarity), maxGrade: integer(d.maxGrade) },
        grade: integer(item.grade),
        fragments: integer(item.fragments),
        duplicates: integer(item.duplicates),
        autoDecomposePortions: item.autoDecomposePortions === undefined ? undefined : integer(item.autoDecomposePortions)
      };
    })
  };
}
export type TreasureStockPage = ReturnType<typeof parseTreasureStock>;

export function parseTreasureMythic(value: unknown) {
  return {
    items: array(row(value).items, value => {
      const { item, d, owned, definition } = panelItem(value);

      return { owned, definition: { ...definition, rarity: rarity(d.rarity) }, gradeName: text(item.gradeName) };
    })
  };
}

export function parseTreasureCultivation(value: unknown) {
  const data = row(value);

  if (data.ownedCount === undefined) {
    const full = parseTreasureOverview(value);
    const owned = full.items.filter(item => item.owned);

    return {
      ownedCount: owned.length,
      experience: full.experience,
      xianYun: full.xianYun,
      canUpgrade: owned.some(item => item.canUpgrade),
      canPromote: owned.some(item => item.canPromote)
    };
  }

  return {
    ownedCount: integer(data.ownedCount),
    experience: integer(data.experience),
    xianYun: integer(data.xianYun),
    canUpgrade: bool(data.canUpgrade),
    canPromote: bool(data.canPromote)
  };
}

export function parseTreasureOverview(value: unknown) {
  const item = row(value);

  return {
    items: array(item.items, ownedTreasure),
    experience: integer(item.experience),
    xianYun: integer(item.xianYun),
    levelCap: integer(item.levelCap),
    fortune: fortune(item.fortune),
    version: integer(item.version),
    decompositionValues: decompositionValues(item.decompositionValues),
    records: treasureRecords(item.records)
  };
}
export type TreasureOverview = ReturnType<typeof parseTreasureOverview>;
export type OwnedTreasure = TreasureOverview['items'][number];
export function parseTreasureCatalog(value: unknown) {
  return array(value, definition);
}
const sources = ['free', 'spirit_crystal', 'dao_crystal', 'treasure_map'] as const;

function source(value: unknown): (typeof sources)[number] {
  if (!sources.includes(value as (typeof sources)[number])) {
    return invalid();
  }

  return value as (typeof sources)[number];
}
function reward(value: unknown) {
  const item = row(value);

  if (!['fragment', 'body'].includes(String(item.kind))) {
    return invalid();
  }
  const autoSynthesized = item.autoSynthesized === undefined ? 0 : integer(item.autoSynthesized);
  const fragmentsRemaining = item.fragmentsRemaining === undefined ? undefined : integer(item.fragmentsRemaining);

  if (fragmentsRemaining !== undefined && fragmentsRemaining > 9) {
    return invalid();
  }

  return {
    treasureId: integer(item.treasureId),
    name: text(item.name),
    rarity: rarity(item.rarity),
    kind: text(item.kind),
    quantity: integer(item.quantity),
    newlyOwned: bool(item.newlyOwned),
    autoSynthesized,
    fragmentsRemaining,
    ...(item.pullIndex === undefined ? {} : { pullIndex: integer(item.pullIndex) }),
    forcedComplete: item.forcedComplete === undefined ? false : bool(item.forcedComplete)
  };
}

function validateIndependentRewards(rewards: ReturnType<typeof reward>[], count: number, priority = false, itemsPerRarity = 4) {
  if ((priority && rewards.length !== count) || rewards.length < count || rewards.length > count * 3) {
    return invalid();
  }
  const pulls = new Map<number, ReturnType<typeof reward>[]>();

  for (const item of rewards) {
    if (
      item.pullIndex === undefined ||
      item.pullIndex < 1 ||
      item.pullIndex > count ||
      Math.floor(item.treasureId / 100) !== item.rarity ||
      item.treasureId % 100 < 1 ||
      item.treasureId % 100 > itemsPerRarity ||
      !item.name.trim()
    ) {
      return invalid();
    }
    const group = pulls.get(item.pullIndex) ?? [];

    group.push(item);
    pulls.set(item.pullIndex, group);
  }
  let previousBody = false;

  for (let index = 1; index <= count; index++) {
    const group = pulls.get(index);

    if (!group?.length || group.length > (priority ? 1 : 3)) {
      return invalid();
    }
    if (group.length === 1 && group[0].kind === 'fragment') {
      const item = group[0];

      if (item.quantity < 1 || item.quantity > 3 || item.forcedComplete) {
        return invalid();
      }
      continue;
    }
    if (
      group.some(item => item.kind !== 'body' || item.quantity !== 1 || item.autoSynthesized !== 0 || (item.fragmentsRemaining ?? 0) !== 0) ||
      (group.length > 1 && (group.some(item => item.rarity < 4) || new Set(group.map(item => item.rarity)).size !== group.length))
    ) {
      return invalid();
    }
    const forced = count === 10 && index === 10 && !previousBody;

    if (group.some(item => item.forcedComplete !== forced)) {
      return invalid();
    }
    previousBody = true;
  }
  if (count === 10 && !previousBody) {
    return invalid();
  }
}
export function parseRelicsOverview(value: unknown) {
  const item = row(value);
  const balances = row(item.balances);
  const shape = row(item.shapeRates);

  return {
    ...(item.rulesVersion === undefined ? {} : { rulesVersion: text(item.rulesVersion) }),
    ...(item.poolVersion === undefined ? {} : { poolVersion: text(item.poolVersion) }),
    serverDate: date(item.serverDate),
    balances: { spiritCrystal: integer(balances.spiritCrystal), daoCrystal: integer(balances.daoCrystal), treasureMaps: integer(balances.treasureMaps) },
    freeAvailable: bool(item.freeAvailable),
    spiritTenDiscountAvailable: bool(item.spiritTenDiscountAvailable),
    ...(item.daoTenDiscountAvailable === undefined ? {} : { daoTenDiscountAvailable: bool(item.daoTenDiscountAvailable) }),
    ...(item.spiritTenCost === undefined ? {} : { spiritTenCost: integer(item.spiritTenCost) }),
    ...(item.daoTenCost === undefined ? {} : { daoTenCost: integer(item.daoTenCost) }),
    ...(item.daoTenUnavailableReason === undefined ? {} : { daoTenUnavailableReason: text(item.daoTenUnavailableReason) }),
    totalExplorations: integer(item.totalExplorations),
    milestoneProgress: integer(item.milestoneProgress),
    pendingSelections: integer(item.pendingSelections),
    shapeRates: {
      singleComplete: number(shape.singleComplete),
      tenExpectedComplete: number(shape.tenExpectedComplete),
      tenAverageComplete: number(shape.tenAverageComplete)
    },
    pity: array(item.pity, value => {
      const p = row(value);
      const parsedRarity = rarity(p.rarity);
      const hardPity = integer(p.hardPity);

      return {
        rarity: parsedRarity,
        name: text(p.name),
        counter: integer(p.counter),
        hardPity: parsedRarity === 6 ? 120 : hardPity,
        ...(p.scope === undefined ? {} : { scope: text(p.scope) }),
        ...(item.rulesVersion === mythicDispersionRulesVersion
          ? {}
          : {
              nextProbability: number(p.nextProbability),
              ...(p.conditionalProbability === undefined ? {} : { conditionalProbability: number(p.conditionalProbability) })
            })
      };
    }),
    wholeRates: array(item.wholeRates, value => {
      const p = row(value);

      return {
        rarity: rarity(p.rarity),
        name: text(p.name),
        probability: number(p.probability),
        ...(p.tenProbability === undefined ? {} : { tenProbability: number(p.tenProbability) }),
        ...(p.scope === undefined ? {} : { scope: text(p.scope) })
      };
    }),
    rules: array(item.rules, text),
    records: array(item.records, value => {
      const record = row(value);

      return {
        operationId: text(record.operationId),
        createdAt: date(record.createdAt),
        source: source(record.source),
        count: integer(record.count),
        paidAmount: integer(record.paidAmount),
        rewards: array(record.rewards, reward)
      };
    })
  };
}
export function parseSpiritVein(value: unknown) {
  const item = row(value);

  return {
    active: bool(item.active),
    startDate: nullableDate(item.startDate),
    endDate: nullableDate(item.endDate),
    remainingDays: integer(item.remainingDays),
    claimableDays: integer(item.claimableDays),
    claimableCrystal: integer(item.claimableCrystal),
    ...(item.claimedDays === undefined ? {} : { claimedDays: integer(item.claimedDays) }),
    ...(item.totalDays === undefined ? {} : { totalDays: integer(item.totalDays) }),
    ...(item.futureDays === undefined ? {} : { futureDays: integer(item.futureDays) }),
    ...(item.reservedDays === undefined ? {} : { reservedDays: integer(item.reservedDays) }),
    maxDays: integer(item.maxDays),
    packageId: item.packageId === null ? null : integer(item.packageId),
    priceAmount: integer(item.priceAmount),
    dailyCrystal: integer(item.dailyCrystal),
    rightsNote: item.rightsNote === undefined ? undefined : text(item.rightsNote),
    immediateDaoCrystal: integer(item.immediateDaoCrystal),
    ...(item.immediateSpiritCrystal === undefined ? {} : { immediateSpiritCrystal: integer(item.immediateSpiritCrystal) }),
    canPurchase: bool(item.canPurchase),
    purchaseUnavailableReason: item.purchaseUnavailableReason === undefined ? undefined : text(item.purchaseUnavailableReason)
  };
}
const kinds = [
  'explore',
  'synthesize',
  'upgrade',
  'promote',
  'select-mythic',
  'claimLease',
  'decompose',
  'batch-promote',
  'batch-upgrade',
  'merchant-exchange'
] as const;

export type TreasurePreviewKind = (typeof kinds)[number];
export const treasureMerchantSkus = ['treasure_map', 'rare_fragment', 'epic_fragment', 'mythic_fragment', 'rare_box', 'epic_box', 'mythic_box'] as const;
export type TreasureMerchantSku = (typeof treasureMerchantSkus)[number];
export function parseTreasureMerchant(value: unknown) {
  const data = row(value);

  if (
    !['treasure-merchant-v1-20261031', 'treasure-merchant-v2-box-prices-20261031', 'treasure-merchant-v3-tiers-20261215'].includes(String(data.rulesVersion))
  ) {
    return invalid();
  }
  const products = array(data.products, value => {
    const product = row(value);

    if (
      !treasureMerchantSkus.includes(product.sku as TreasureMerchantSku) ||
      !['map', 'fragment', 'lootbox'].includes(String(product.kind)) ||
      !['weekly', 'monthly'].includes(String(product.period))
    ) {
      return invalid();
    }
    const limit = product.limit === null ? null : integer(product.limit);
    const remaining = product.remaining === null ? null : integer(product.remaining);
    const unitPrice = integer(product.unitPrice);

    if (unitPrice < 1 || (limit === null) !== (remaining === null)) {
      return invalid();
    }

    return {
      sku: product.sku as TreasureMerchantSku,
      name: text(product.name),
      kind: product.kind as 'map' | 'fragment' | 'lootbox',
      rarity: integer(product.rarity),
      unitPrice,
      period: product.period as 'weekly' | 'monthly',
      periodKey: date(product.periodKey),
      limit,
      purchased: integer(product.purchased),
      remaining,
      maxQuantity: integer(product.maxQuantity),
      available: bool(product.available),
      unavailableReason: text(product.unavailableReason),
      ...(product.tier === undefined ? {} : { tier: integer(product.tier) }),
      ...(product.nextUnitPrice === undefined ? {} : { nextUnitPrice: integer(product.nextUnitPrice) })
    };
  });

  if (new Set(products.map(product => product.sku)).size !== products.length) {
    return invalid();
  }

  return {
    rulesVersion: text(data.rulesVersion),
    poolVersion: text(data.poolVersion),
    xianYun: integer(data.xianYun),
    weekStart: date(data.weekStart),
    weekEnd: date(data.weekEnd),
    monthStart: date(data.monthStart),
    monthEnd: date(data.monthEnd),
    products
  };
}
export type TreasureMerchantOverview = ReturnType<typeof parseTreasureMerchant>;

export function parseTreasureMerchantExchange(value: unknown) {
  const data = row(value);
  const operationId = text(data.operationId);
  const message = text(data.message);
  const sku = data.sku as TreasureMerchantSku;
  const quantity = integer(data.quantity);
  const price = integer(data.unitPrice);
  const cost = integer(data.cost);
  const rewards = array(data.rewards, reward);
  const items = array(data.items, value => {
    const item = row(value);

    return { category: text(item.category), id: integer(item.id), name: text(item.name), quantity: integer(item.quantity) };
  });
  const fragmentRarity = ({ rare_fragment: 4, epic_fragment: 5, mythic_fragment: 6 } as Record<string, number>)[sku];

  if (
    !operationId ||
    !message ||
    !treasureMerchantSkus.includes(sku) ||
    quantity < 1 ||
    quantity > 1000 ||
    !price ||
    cost !== price * quantity ||
    !/^\d{4}-\d{2}-\d{2}$/.test(text(data.periodKey))
  ) {
    return invalid();
  }
  if (fragmentRarity) {
    if (
      items.length ||
      rewards.length !== quantity ||
      rewards.some(
        item => item.kind !== 'fragment' ||
          item.rarity !== fragmentRarity ||
          item.quantity !== 1 ||
          !item.name ||
          item.treasureId < fragmentRarity * 100 + 1 ||
          item.treasureId > fragmentRarity * 100 + 6
      )
    ) {
      return invalid();
    }
  } else if (
    rewards.length ||
    items.length !== 1 ||
    items[0].category !== (sku === 'treasure_map' ? 'item' : 'lootbox') ||
    !items[0].id ||
    !items[0].name ||
    items[0].quantity !== quantity
  ) {
    return invalid();
  }

  return { operationId, message, rewards, items };
}

export function validTreasureConfirmationRef(value: string): boolean {
  return /^r1_[0-9a-z]{1,13}_b_[0-9a-z]{1,13}_[0-9a-f]{24}$/.test(value) && [...`/确认宝物 ${value}`].length <= 80;
}
function scopedDecomposition(envelope: Record<string, unknown>, value: unknown, totalField: 'totalXianYun' | 'xianYun') {
  if (envelope.decomposeRarity === undefined) {
    return undefined;
  }
  const selectedRarity = rarity(envelope.decomposeRarity);
  const plan = row(value);

  if (envelope.kind !== 'decompose' || (totalField === 'totalXianYun' && plan.allMaxed !== true)) {
    return invalid();
  }
  const ids = new Set<number>();
  let portions = 0;
  let duplicates = 0;
  let fragments = 0;
  let xianYun = 0;

  const items = array(plan.items, value => {
    const item = row(value);
    const id = integer(item.treasureId);
    const quantity = integer(item.quantity);
    const unit = integer(item.unitXianYun);
    const amount = integer(item.xianYun);

    if (
      ids.has(id) ||
      rarity(item.rarity) !== selectedRarity ||
      Math.floor(id / 100) !== selectedRarity ||
      id % 100 < 1 ||
      id % 100 > 6 ||
      item.kind !== 'portion' ||
      !quantity ||
      !unit ||
      quantity * unit !== amount
    ) {
      return invalid();
    }
    ids.add(id);
    portions += quantity;
    duplicates += Math.floor(quantity / 10);
    fragments += quantity % 10;
    xianYun += amount;

    return { id, name: text(item.name), quantity, amount };
  });

  if (!items.length || !Number.isSafeInteger(portions) || xianYun !== integer(plan[totalField])) {
    return invalid();
  }

  return { rarity: selectedRarity, items, portions, duplicates, fragments, xianYun };
}
function treasureCultivationChange(envelope: Record<string, unknown>) {
  if (envelope.cultivationChange === undefined) {
    return undefined;
  }
  if (envelope.kind !== 'upgrade' && envelope.kind !== 'promote') {
    return invalid();
  }
  const change = row(envelope.cultivationChange);

  return {
    before: { attributes: attributes(change.beforeAttributes), percentAttributes: attributes(change.beforePercentAttributes) },
    after: { attributes: attributes(change.afterAttributes), percentAttributes: attributes(change.afterPercentAttributes) }
  };
}

export type TreasureDecompositionView = { rarity: number; page: number };

function treasureDecompositionView(envelope: Record<string, unknown>): TreasureDecompositionView | undefined {
  if (envelope.decompositionView === undefined) {
    return undefined;
  }
  const view = row(envelope.decompositionView);
  const page = integer(view.page);
  const selectedRarity = rarity(view.rarity);

  if (
    envelope.kind !== 'decompose' ||
    page < 1 ||
    page > 999999999 ||
    (envelope.decomposeRarity !== undefined && envelope.decomposeRarity !== selectedRarity)
  ) {
    return invalid();
  }

  return { rarity: selectedRarity, page };
}

export function parseTreasureConfirmation(value: unknown) {
  const item = row(value);

  if (!kinds.includes(item.kind as TreasurePreviewKind)) {
    return invalid();
  }
  const confirmationRef = text(item.confirmationRef);

  if (!validTreasureConfirmationRef(confirmationRef)) {
    return invalid();
  }

  return {
    kind: item.kind as TreasurePreviewKind,
    shouldConfirm: item.shouldConfirm !== false,
    summary: array(item.summary, text),
    decomposition: scopedDecomposition(item, item.data, 'totalXianYun'),
    cultivationChange: treasureCultivationChange(item),
    confirmationRef,
    expiresAt: date(item.expiresAt),
    operationId: text(item.operationId)
  };
}
function parseTreasureUpgradeBlock(item: Record<string, unknown>) {
  const block = row(item.upgradeBlock);
  const treasureId = integer(block.treasureId);
  const currentLevel = integer(block.currentLevel);
  const levelCap = integer(block.levelCap);
  const recoverPath = (['relics', 'realm', 'experience'] as const).find(path => path === block.recoverPath);
  const progress = block.progress === undefined ? undefined : upgradeProgress(block.progress);

  if (
    item.confirmationRef ||
    block.kind !== 'hardGate' ||
    treasureId < 101 ||
    treasureId > 606 ||
    treasureId % 100 < 1 ||
    treasureId % 100 > 6 ||
    (block.recoverPath !== undefined && recoverPath === undefined) ||
    (recoverPath === 'experience' ? !progress || progress.experience.missing <= 0 : progress !== undefined)
  ) {
    return invalid();
  }

  return { upgradeBlock: { treasureId, treasureName: text(block.treasureName), currentLevel, levelCap, recoverPath, progress } };
}

export function parseTreasureActionPreview(value: unknown) {
  const item = row(value);

  if (item.kind === 'upgrade' && item.upgradeBlock !== undefined) {
    return parseTreasureUpgradeBlock(item);
  }
  if (item.kind !== 'promote' || item.promotionBlock === undefined) {
    return parseTreasureConfirmation(value);
  }
  const block = row(item.promotionBlock);
  const recoverPath = promotionRecoveryPaths.find(path => path === block.recoverPath);
  const treasureId = integer(block.treasureId);

  if (
    block.kind !== 'hardGate' ||
    item.confirmationRef ||
    treasureId < 101 ||
    treasureId > 606 ||
    treasureId % 100 < 1 ||
    treasureId % 100 > 6 ||
    (block.recoverPath !== undefined && recoverPath === undefined)
  ) {
    return invalid();
  }

  return {
    promotionBlock: {
      treasureId,
      treasureName: text(block.treasureName),
      recoverPath,
      requirement: block.requirement === undefined ? undefined : promotionRequirement(block.requirement),
      experience: block.experience === undefined ? undefined : promotionRequirement(block.experience),
      levelCap: block.levelCap === undefined ? undefined : integer(block.levelCap)
    }
  };
}

export type TreasurePromotionRequirement = ReturnType<typeof promotionRequirement>;

export function parseTreasureReceipt(value: unknown) {
  const item = row(value);

  if (!kinds.includes(item.kind as TreasurePreviewKind)) {
    return invalid();
  }
  const result = row(item.result);

  if (result.operationId !== item.operationId) {
    return invalid();
  }
  if (item.kind === 'explore' && (!Array.isArray(result.rewards) || result.rewards.length < integer(result.count))) {
    return invalid();
  }
  if (item.kind === 'explore') {
    const count = integer(result.count);
    const expandedPool =
      ((result.poolVersion === 'treasure-36-v2' || result.poolVersion === 'treasure-36-maxed-v3') &&
        isActualExplorationPityRulesVersion(result.rulesVersion)) ||
      (result.poolVersion === 'treasure-36-dispersion-v4' && result.rulesVersion === mythicDispersionRulesVersion);

    if (result.poolVersion !== undefined && result.poolVersion !== 'treasure-24-v1' && !expandedPool) {
      return invalid();
    }

    if (![1, 10].includes(count)) {
      return invalid();
    }
    if (
      [
        'treasure-v5-priority-20261029',
        'treasure-v6-shape12-20261029',
        'treasure-v7-v5-shape12-20261029',
        'treasure-v8-first-guards-20261029',
        'treasure-v9-first-guards-merge-20261029',
        'treasure-v10-exploration-pity-20261029',
        mythicDispersionRulesVersion
      ].includes(String(result.rulesVersion))
    ) {
      if (result.experienceGranted !== count * 100) {
        return invalid();
      }
      validateIndependentRewards(array(result.rewards, reward), count, true, expandedPool ? 6 : 4);
    } else if (result.rulesVersion === 'treasure-v4-independent-20261029') {
      if (result.experienceGranted !== count * 100) {
        return invalid();
      }
      validateIndependentRewards(array(result.rewards, reward), count);
    } else if (result.rulesVersion === 'treasure-v3-complete-20261027') {
      if ((result.rewards as unknown[]).length !== count || result.experienceGranted !== count * 100) {
        return invalid();
      }
    } else if (!['treasure-v1-20261027', 'treasure-v2-20261027-first-drop'].includes(String(result.rulesVersion))) {
      return invalid();
    }
  }
  const batch = item.kind === 'batch-promote' || item.kind === 'batch-upgrade';
  const batchItems = batch
    ? array(result.items, value => {
        const entry = row(value);

        return {
          treasureId: integer(entry.treasureId),
          name: text(entry.name),
          rarity: rarity(entry.rarity),
          fromLevel: integer(entry.fromLevel),
          toLevel: integer(entry.toLevel),
          fromGrade: integer(entry.fromGrade),
          toGrade: integer(entry.toGrade),
          experienceCost: integer(entry.experienceCost),
          duplicatesCost: integer(entry.duplicatesCost),
          xianYunCost: integer(entry.xianYunCost),
          ...(entry.fromGradeName === undefined ? {} : { fromGradeName: text(entry.fromGradeName) }),
          ...(entry.toGradeName === undefined ? {} : { toGradeName: text(entry.toGradeName) })
        };
      })
    : undefined;

  if (batchItems && !batchItems.length) {
    return invalid();
  }

  return {
    kind: item.kind as TreasurePreviewKind,
    operationId: text(item.operationId),
    merchantExchange: item.kind === 'merchant-exchange' && result.sku !== undefined ? parseTreasureMerchantExchange(result) : undefined,
    decomposition: scopedDecomposition(item, result, 'xianYun'),
    decompositionView: treasureDecompositionView(item),
    result: {
      operationId: text(result.operationId),
      message: text(result.message),
      ...(item.kind === 'explore'
        ? {
            rewards: array(result.rewards, reward),
            rulesVersion: text(result.rulesVersion),
            ...(result.poolVersion === undefined ? {} : { poolVersion: text(result.poolVersion) }),
            source: source(result.source),
            count: integer(result.count),
            paidAmount: integer(result.paidAmount),
            experienceGranted: integer(result.experienceGranted)
          }
        : {}),
      ...(item.kind === 'claimLease' ? { days: integer(result.days), spiritCrystal: integer(result.spiritCrystal) } : {}),
      ...(batchItems
        ? {
            items: batchItems,
            experienceCost: integer(result.experienceCost),
            duplicatesCost: integer(result.duplicatesCost),
            xianYunCost: integer(result.xianYunCost)
          }
        : {})
    }
  };
}

export function parseTreasureDailyPacks(value: unknown) {
  const data = row(value);

  return {
    serverDate: date(data.serverDate),
    unresolvedOrderNo: data.unresolvedOrderNo === null ? null : text(data.unresolvedOrderNo),
    quotas: array(data.quotas, value => {
      const q = row(value);

      return { sku: text(q.sku), limit: integer(q.limit), successful: integer(q.successful), pending: integer(q.pending), remaining: integer(q.remaining) };
    }),
    products: array(data.products, value => {
      const p = row(value);

      return {
        sku: text(p.sku),
        name: text(p.name),
        packageId: p.packageId === null ? null : integer(p.packageId),
        priceAmount: integer(p.priceAmount),
        basePriceAmount: p.basePriceAmount === undefined ? integer(p.priceAmount) : integer(p.basePriceAmount),
        creditedAmount: p.creditedAmount === undefined ? 0 : integer(p.creditedAmount),
        canClaimFree: p.canClaimFree === undefined ? false : bool(p.canClaimFree),
        limit: integer(p.limit),
        remaining: integer(p.remaining),
        available: bool(p.available),
        unavailableReason: text(p.unavailableReason),
        label: text(p.label),
        promotionTexts: array(p.promotionTexts, text),
        rewardParts: array(p.rewardParts, value => {
          const r = row(value);

          return {
            kind: text(r.kind),
            name: text(r.name),
            quantity: integer(r.quantity),
            independentRolls: r.independentRolls === undefined ? undefined : integer(r.independentRolls),
            perRoll: r.perRoll === undefined ? undefined : integer(r.perRoll)
          };
        })
      };
    })
  };
}

export function parseDailyPackFreePreview(value: unknown) {
  const data = row(value);
  const confirmationRef = text(data.confirmationRef);
  const summary = array(data.summary, text);
  const operationId = text(data.operationId);

  if (
    data.kind !== 'daily-pack-free' ||
    !validTreasureConfirmationRef(confirmationRef) ||
    !summary.length ||
    summary.some(line => !line.trim()) ||
    !operationId.trim()
  ) {
    return invalid();
  }

  return { kind: 'daily-pack-free' as const, confirmationRef, summary, expiresAt: date(data.expiresAt), operationId };
}

export function parseDailyPackFreeReceipt(value: unknown) {
  const data = row(value);
  const result = row(data.result);
  const grant = row(result.dailyTreasurePack);

  if (data.kind !== 'daily-pack-free' || result.operationId !== data.operationId || !text(data.operationId).trim() || grant.sku !== 'all') {
    return invalid();
  }

  return {
    operationId: text(data.operationId),
    message: text(result.message),
    grant: {
      businessDate: date(grant.businessDate),
      spiritCrystal: integer(grant.spiritCrystal),
      daoCrystal: integer(grant.daoCrystal),
      treasureMaps: integer(grant.treasureMaps),
      fragments: array(grant.fragments, value => {
        const item = row(value);

        return { treasureId: integer(item.treasureId), name: text(item.name), rarity: rarity(item.rarity), quantity: integer(item.quantity) };
      }),
      promotionTexts: grant.promotionTexts === undefined ? [] : array(grant.promotionTexts, text)
    }
  };
}

export function parseSpiritVeinCalendar(value: unknown) {
  const data = row(value);
  const page = integer(data.page);
  const totalPages = integer(data.totalPages);
  const totalDays = integer(data.totalDays);
  const items = array(data.items, value => {
    const item = row(value);
    const day = integer(item.day);
    const rewardDate = text(item.rewardDate);
    const time = Date.parse(`${rewardDate}T00:00:00Z`);

    if (
      day < 1 ||
      day > totalDays ||
      !/^\d{4}-\d{2}-\d{2}$/.test(rewardDate) ||
      !Number.isFinite(time) ||
      new Date(time).toISOString().slice(0, 10) !== rewardDate ||
      !['claimed', 'claimable', 'upcoming'].includes(String(item.state))
    ) {
      return invalid();
    }

    return { day, rewardDate, spiritCrystal: integer(item.spiritCrystal), state: item.state as 'claimed' | 'claimable' | 'upcoming' };
  });

  if (page < 1 || totalPages < 1 || page > totalPages || items.length > 7) {
    return invalid();
  }

  const claimableDays = data.claimableDays === undefined ? undefined : integer(data.claimableDays);

  if (claimableDays !== undefined && (claimableDays < 0 || claimableDays > totalDays)) {
    return invalid();
  }

  return { page, totalPages, totalDays, items, claimableDays };
}
