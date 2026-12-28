import type { MarketBrowseData } from '../schemas/market-browse-query';
import { readMarketSpiritPet, type MarketSpiritPet } from '../schemas/market-spirit-pet';
import { isMarketSearchReference } from '@src/utils/searchReference';

interface MarketBubbleItem {
  listingId: number;
  sellerName: string;
  itemCategory: string;
  itemCategoryLabel: string;
  templateItemId?: number;
  itemName: string;
  quantity: number;
  unitPriceAmount: number;
  currencyName: string;
  canPurchase: boolean;
  purchaseUnavailableReason?: string;
  attributeText?: string;
  upgradeHint?: string;
  weightG?: number;
  fishRealm?: number;
  spiritPet?: MarketSpiritPet;
}

type MarketBubbleResponse =
  | { view: 'guide'; spiritsCrystal: number | null }
  | (Pick<MarketBrowseData, 'spiritsCrystal' | 'quota' | 'pagination'> & {
      view: 'browse';
      searchReference?: string;
      items: MarketBubbleItem[];
    });

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isInteger = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const invalid = () => new Error('珍宝楼浏览响应不完整');

function readItem(value: unknown): MarketBubbleItem {
  if (!isRecord(value)) {
    throw invalid();
  }
  const {
    listingId,
    sellerName,
    itemCategory,
    itemCategoryLabel,
    templateItemId,
    itemName,
    quantity,
    unitPriceAmount,
    currencyName,
    canPurchase,
    upgradeHint,
    weightG,
    fishRealm,
    spiritPet
  } = value;
  const attributeText = value.attributeText ?? (isRecord(value.attributeView) ? value.attributeView.attrText : undefined);

  if (
    !isInteger(listingId) ||
    !isInteger(quantity) ||
    !isInteger(unitPriceAmount) ||
    !isText(sellerName) ||
    !isText(itemCategory) ||
    !isText(itemCategoryLabel) ||
    !isText(itemName) ||
    !isText(currencyName) ||
    typeof canPurchase !== 'boolean' ||
    (templateItemId !== undefined && templateItemId !== null && !isInteger(templateItemId)) ||
    (attributeText !== undefined && attributeText !== null && !isText(attributeText)) ||
    (upgradeHint !== undefined && !isText(upgradeHint)) ||
    (weightG !== undefined && !isInteger(weightG)) ||
    (fishRealm !== undefined && !isInteger(fishRealm))
  ) {
    throw invalid();
  }

  return {
    listingId,
    sellerName,
    itemCategory,
    itemCategoryLabel,
    templateItemId: templateItemId ?? undefined,
    itemName,
    quantity,
    unitPriceAmount,
    currencyName,
    canPurchase,
    purchaseUnavailableReason: isText(value.purchaseUnavailableReason) ? value.purchaseUnavailableReason : undefined,
    attributeText: attributeText ?? undefined,
    upgradeHint,
    weightG,
    fishRealm,
    spiritPet: spiritPet === undefined ? undefined : readMarketSpiritPet(spiritPet)
  };
}

export function parseMarketBubble(value: unknown, expected: 'guide' | 'browse'): MarketBubbleResponse {
  if (!isRecord(value) || value.view !== expected) {
    throw invalid();
  }
  const { spiritsCrystal, quota, pagination, items, searchReference } = value;

  if (expected === 'guide') {
    if (spiritsCrystal !== null && !isInteger(spiritsCrystal)) {
      throw invalid();
    }

    return { view: 'guide', spiritsCrystal };
  }
  if (
    !isInteger(spiritsCrystal) ||
    !isRecord(quota) ||
    !isRecord(pagination) ||
    !Array.isArray(items) ||
    !isInteger(quota.dailyLimit) ||
    !isInteger(quota.dailyUsed) ||
    !isInteger(quota.remaining) ||
    !isInteger(pagination.currentPage) ||
    !isInteger(pagination.totalPages) ||
    !isInteger(pagination.total)
  ) {
    throw invalid();
  }

  return {
    view: 'browse',
    spiritsCrystal,
    quota: { dailyLimit: quota.dailyLimit, dailyUsed: quota.dailyUsed, remaining: quota.remaining },
    pagination: { currentPage: pagination.currentPage, totalPages: pagination.totalPages, total: pagination.total },
    searchReference: isMarketSearchReference(searchReference) ? searchReference : undefined,
    items: items.map(readItem)
  };
}
