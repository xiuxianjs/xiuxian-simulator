import { exactInteger } from '../core/exact-json';
import { assertPlayerShopInfo } from '../schemas/player-shop-visit-query';
import { assertMarketBrowseItem } from '../schemas/market-browse-item';
import { requestBackend } from './client';
import type { BackendRequestContext } from './context';
import type { PlayerShopVisitData } from '../schemas/player-shop-visit-query';

const integer = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value);

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const date = (value: unknown): boolean => typeof value === 'string' && Number.isFinite(Date.parse(value));

function assertVisitShop(data: unknown): asserts data is PlayerShopVisitData {
  const value = data as Partial<PlayerShopVisitData> | null;

  if (
    !record(value) ||
    !value ||
    !record(value.currencies) ||
    !Array.isArray(value.items) ||
    !record(value.pagination) ||
    (value.shop !== null && !record(value.shop))
  ) {
    throw new Error('逛店响应不完整');
  }
  const currencies = value.currencies;

  if (
    !['spiritStone', 'spiritsCrystal', 'spiritsMilk', 'signInCoin', 'towerScore', 'reputation', 'tongxin', 'greenBottle'].every(key => isExactBalance(currencies[key])
    ) ||
    ![value.pagination.currentPage, value.pagination.totalPages, value.pagination.total].every(integer)
  ) {
    throw new Error('逛店响应不完整');
  }
  if (value.shop !== null) {
    assertPlayerShopInfo(value.shop, '逛店响应不完整');
  }
  for (const item of value.items) {
    assertMarketBrowseItem(item, '逛店响应不完整');
    if (!integer(item.status) || (item.lockedUntil !== null && !date(item.lockedUntil))) {
      throw new Error('逛店响应不完整');
    }
  }
}

export async function getBackendPlayerShopVisit(
  bid: string | undefined,
  uid: number,
  ownerId: number,
  page: number,
  request?: BackendRequestContext
): Promise<PlayerShopVisitData> {
  if (!bid) {
    throw new Error('操作缺少平台身份');
  }
  const data = await requestBackend(bid, 'get_players_id_market_shops_ownerId_browse', {
    path: { id: uid, ownerId },
    query: { page },
    ...(request?.requestId ? { requestId: request.requestId } : {})
  });

  return parseBackendPlayerShopVisit(data);
}

export function parseBackendPlayerShopVisit(data: unknown): PlayerShopVisitData {
  assertVisitShop(data);

  return data;
}

function isExactBalance(value: unknown): boolean {
  try {
    exactInteger(value);

    return true;
  } catch {
    return false;
  }
}

/** QQ display facts. The shared V1 and Expose parser still accepts the full model. */
export function parsePlayerShopBubble(value: unknown) {
  const invalid = () => new Error('逛店响应不完整');

  if (!record(value) || !record(value.currencies) || !record(value.shop) || !record(value.pagination) || !Array.isArray(value.items)) {
    throw invalid();
  }

  const { shop, pagination, items, currencies } = value;
  const { userId, heatScore, totalSales, ownerName, shopName, levelName, description } = shop;
  const { currentPage, totalPages } = pagination;
  const { shopId, activeListings, level } = shop;

  if (
    [shopId, activeListings, level].some(value => value !== undefined && (!integer(value) || value < 0)) ||
    !integer(userId) ||
    !integer(heatScore) ||
    !integer(totalSales) ||
    typeof ownerName !== 'string' ||
    typeof shopName !== 'string' ||
    typeof levelName !== 'string' ||
    (description !== undefined && description !== null && typeof description !== 'string') ||
    !integer(currentPage) ||
    !integer(totalPages)
  ) {
    throw invalid();
  }

  return {
    shop: { shopId, activeListings, level, userId, heatScore, totalSales, ownerName, shopName, levelName, description },
    pagination: { currentPage, totalPages },
    currencies: {
      spiritStone: exactInteger(currencies.spiritStone),
      spiritsCrystal: exactInteger(currencies.spiritsCrystal),
      spiritsMilk: exactInteger(currencies.spiritsMilk),
      signInCoin: exactInteger(currencies.signInCoin),
      towerScore: exactInteger(currencies.towerScore),
      reputation: exactInteger(currencies.reputation),
      tongxin: exactInteger(currencies.tongxin),
      greenBottle: exactInteger(currencies.greenBottle)
    },
    items: items.map(item => {
      if (!record(item)) {
        throw invalid();
      }
      const { listingId, itemCategoryLabel, itemName, quantity, unitPriceAmount, currencyName, canPurchase } = item;
      const attributeText = item.attributeText ?? (record(item.attributeView) ? item.attributeView.attrText : undefined);

      if (
        !integer(listingId) ||
        !integer(quantity) ||
        !integer(unitPriceAmount) ||
        typeof itemCategoryLabel !== 'string' ||
        typeof itemName !== 'string' ||
        typeof currencyName !== 'string' ||
        typeof canPurchase !== 'boolean' ||
        (attributeText !== undefined && attributeText !== null && typeof attributeText !== 'string')
      ) {
        throw invalid();
      }

      return { listingId, itemCategoryLabel, itemName, quantity, unitPriceAmount, currencyName, canPurchase, attributeText };
    })
  };
}
