import { assertMyMarketInstance } from '../schemas/my-market-listings';
import type { MyMarketListing, MyMarketListingPage } from '../schemas/my-market-listings';
import { assertMarketFish } from '../schemas/market-fish';
import { readMarketSpiritPet } from '../schemas/market-spirit-pet';

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('我的上架响应不完整');
  }

  return value as Record<string, unknown>;
}
export function parseMyMarketListings(data: unknown): MyMarketListingPage {
  const row = record(data);
  const pagination = record(row.pagination);

  if (
    !Array.isArray(row.items) ||
    !['currentPage', 'totalPages', 'total'].every(k => typeof pagination[k] === 'number' && Number.isSafeInteger(pagination[k]))
  ) {
    throw new Error('我的上架响应不完整');
  }
  for (const value of row.items) {
    const item = record(value);

    if (
      !['listingId', 'status'].every(k => typeof item[k] === 'number' && Number.isSafeInteger(item[k])) ||
      !['quantity', 'unitPriceAmount', 'totalPriceAmount'].every(k => typeof item[k] === 'number' && Number.isFinite(item[k])) ||
      !['itemCategory', 'itemCategoryLabel', 'itemName', 'currencyCode', 'currencyName', 'lockTag'].every(k => typeof item[k] === 'string') ||
      !['itemType', 'itemSubtype'].every(k => item[k] === null || typeof item[k] === 'string') ||
      !['createdAt', 'expiresAt', 'lockedUntil'].every(k => item[k] === null || (typeof item[k] === 'string' && Number.isFinite(Date.parse(item[k])))) ||
      typeof item.attributeAvailable !== 'boolean'
    ) {
      throw new Error('挂单字段不完整');
    }
    assertMyMarketInstance(item.attributes, '挂单属性不完整');
    assertMarketFish(item, '挂单鱼实例编号或重量不完整');
    if (item.spiritPet !== undefined) {
      readMarketSpiritPet(item.spiritPet);
    }
    if (item.attributeView !== null) {
      const view = record(item.attributeView);

      if (typeof view.hidden !== 'boolean' || (view.attrText !== null && typeof view.attrText !== 'string')) {
        throw new Error('挂单属性视图不完整');
      }
    }
  }

  return row as unknown as MyMarketListingPage;
}

type MyMarketBubbleListing = Pick<
  MyMarketListing,
  | 'listingId'
  | 'itemCategory'
  | 'itemCategoryLabel'
  | 'itemName'
  | 'quantity'
  | 'unitPriceAmount'
  | 'totalPriceAmount'
  | 'currencyName'
  | 'lockTag'
  | 'weightG'
  | 'spiritPet'
> & { displayTime: string | null; expiresAt?: string | null; lockedUntil?: string | null; attributeText?: string };

type MyMarketBubblePage = {
  items: MyMarketBubbleListing[];
  pagination: Pick<MyMarketListingPage['pagination'], 'currentPage' | 'totalPages'>;
};

export function parseMyMarketListingsBubble(data: unknown): MyMarketBubblePage {
  const row = record(data);
  const pagination = record(row.pagination);

  if ('total' in pagination) {
    const full = parseMyMarketListings(data);

    return {
      pagination: full.pagination,
      items: full.items.map(item => ({
        ...item,
        displayTime: item.expiresAt ?? item.createdAt,
        attributeText: item.attributeView?.attrText ?? undefined
      }))
    };
  }
  if (!Array.isArray(row.items) || !['currentPage', 'totalPages'].every(k => typeof pagination[k] === 'number' && Number.isSafeInteger(pagination[k]))) {
    throw new Error('我的上架响应不完整');
  }
  for (const value of row.items) {
    const item = record(value);

    if (
      typeof item.listingId !== 'number' ||
      !Number.isSafeInteger(item.listingId) ||
      !['quantity', 'unitPriceAmount', 'totalPriceAmount'].every(k => typeof item[k] === 'number' && Number.isFinite(item[k])) ||
      !['itemCategory', 'itemCategoryLabel', 'itemName', 'currencyName', 'lockTag'].every(k => typeof item[k] === 'string') ||
      [item.lockedUntil, item.expiresAt].some(
        value => value !== null && value !== undefined && (typeof value !== 'string' || !Number.isFinite(Date.parse(value)))
      ) ||
      (item.displayTime !== null && (typeof item.displayTime !== 'string' || !Number.isFinite(Date.parse(item.displayTime)))) ||
      (item.attributeText !== undefined && typeof item.attributeText !== 'string') ||
      (item.itemCategory === 'fish' && (typeof item.weightG !== 'number' || !Number.isSafeInteger(item.weightG) || item.weightG <= 0))
    ) {
      throw new Error('挂单字段不完整');
    }
    if (item.spiritPet !== undefined) {
      readMarketSpiritPet(item.spiritPet);
    }
  }

  return row as unknown as MyMarketBubblePage;
}
