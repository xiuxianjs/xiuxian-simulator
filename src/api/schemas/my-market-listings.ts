import type { MarketSpiritPet } from './market-spirit-pet';

export interface MyMarketInstance {
  catchId?: string | null;
  weightG?: number | null;
  status: number | null;
  gradeId: number | null;
  washCount: number | null;
  hasUpgraded: number | null;
  physicalAttack: number | null;
  magicAttack: number | null;
  physicalDefense: number | null;
  magicDefense: number | null;
  hp: number | null;
  physicalAttackPercent: number | null;
  magicAttackPercent: number | null;
  physicalDefensePercent: number | null;
  magicDefensePercent: number | null;
  hpPercent: number | null;
  speed: number | null;
  critRate: number | null;
  critDamage: number | null;
  antiCritRate?: number | null;
  critDamageImmunity?: number | null;
  hitRate?: number | null;
  dodgeRate?: number | null;
  speedPercent?: number | null;
  maxPhysicalAttack: number | null;
  maxMagicAttack: number | null;
  maxPhysicalDefense: number | null;
  maxMagicDefense: number | null;
  maxHp: number | null;
  maxPhysicalAttackPercent: number | null;
  maxMagicAttackPercent: number | null;
  maxPhysicalDefensePercent: number | null;
  maxMagicDefensePercent: number | null;
  maxHpPercent: number | null;
  maxSpeed: number | null;
  maxCritRate: number | null;
  maxCritDamage: number | null;
  maxAntiCritRate?: number | null;
  maxCritDamageImmunity?: number | null;
  maxHitRate?: number | null;
  maxDodgeRate?: number | null;
  maxSpeedPercent?: number | null;
}
export interface MyMarketListing {
  spiritPet?: MarketSpiritPet;
  catchId?: string;
  weightG?: number;
  listingId: number;
  itemCategory: string;
  itemCategoryLabel: string;
  itemType: string | null;
  itemSubtype: string | null;
  itemName: string;
  quantity: number;
  unitPriceAmount: number;
  currencyCode: string;
  currencyName: string;
  totalPriceAmount: number;
  lockTag: string;
  createdAt: string | null;
  expiresAt: string | null;
  lockedUntil: string | null;
  status: number;
  attributeAvailable: boolean;
  attributes: MyMarketInstance | null;
  attributeView: { attrText: string | null; hidden: boolean } | null;
}
export interface MyMarketListingPage {
  items: MyMarketListing[];
  pagination: { currentPage: number; totalPages: number; total: number };
}
export interface MarketListingLockRefreshResult {
  expired: number;
  unlocked: number;
}

export function assertMyMarketInstance(value: unknown, message: string): asserts value is MyMarketInstance | null {
  if (value === null) {
    return;
  }
  if (typeof value !== 'object' || !value || Array.isArray(value)) {
    throw new Error(message);
  }
  const attrs = value as Record<string, unknown>;

  if (
    ![
      'antiCritRate',
      'maxAntiCritRate',
      'critDamageImmunity',
      'maxCritDamageImmunity',
      'hitRate',
      'maxHitRate',
      'dodgeRate',
      'maxDodgeRate',
      'speedPercent',
      'maxSpeedPercent'
    ].every(key => attrs[key] === undefined || attrs[key] === null || Number.isFinite(attrs[key])) ||
    !['status', 'gradeId', 'washCount', 'hasUpgraded'].every(
      key => attrs[key] === null || (typeof attrs[key] === 'number' && Number.isSafeInteger(attrs[key]))
    ) ||
    ![
      'physicalAttack',
      'magicAttack',
      'physicalDefense',
      'magicDefense',
      'hp',
      'physicalAttackPercent',
      'magicAttackPercent',
      'physicalDefensePercent',
      'magicDefensePercent',
      'hpPercent',
      'speed',
      'critRate',
      'critDamage',
      'maxPhysicalAttack',
      'maxMagicAttack',
      'maxPhysicalDefense',
      'maxMagicDefense',
      'maxHp',
      'maxPhysicalAttackPercent',
      'maxMagicAttackPercent',
      'maxPhysicalDefensePercent',
      'maxMagicDefensePercent',
      'maxHpPercent',
      'maxSpeed',
      'maxCritRate',
      'maxCritDamage'
    ].every(key => attrs[key] === null || (typeof attrs[key] === 'number' && Number.isFinite(attrs[key])))
  ) {
    throw new Error(message);
  }
}
