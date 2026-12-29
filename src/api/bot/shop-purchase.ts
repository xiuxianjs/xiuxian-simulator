type ShopPriceDisplay = { unitPrice: string; balance: string; limit: string };

export type ShopPurchasePreview = {
  display?: ShopPriceDisplay;
  productId: number;
  shopCode: string;
  name: string;
  paid: string;
  granted: number;
  buyCount: number;
  needsConfirmation: boolean;
  plotIndices?: number[];
};

export type ShopPurchaseSettlement = {
  display?: ShopPriceDisplay;
  productId?: number;
  shopCode?: string;
  plotSummary?: string;
  name: string;
  paid: string;
  granted: number;
  buyCount: number;
};

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const positiveInteger = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

export function validateShopDisplay(value: unknown) {
  if (value !== undefined && (!record(value) || ![value.unitPrice, value.balance, value.limit].every(v => typeof v === 'string' && v.trim()))) {
    throw new Error('商店报价明细不完整');
  }
}

export function decodeShopPreview(data: unknown): ShopPurchasePreview {
  if (
    !record(data) ||
    !positiveInteger(data.productId) ||
    typeof data.shopCode !== 'string' ||
    typeof data.name !== 'string' ||
    typeof data.paid !== 'string' ||
    !positiveInteger(data.granted) ||
    !positiveInteger(data.buyCount) ||
    typeof data.needsConfirmation !== 'boolean'
  ) {
    throw new Error('商店预检响应不完整');
  }

  validateShopDisplay(data.display);

  return data as ShopPurchasePreview;
}
