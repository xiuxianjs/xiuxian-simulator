import { isShopPurchaseReference } from './interaction-overview';
import { parseBackendCompanionShopPreview } from './companion-shop-purchase';

export function parseRobotCompanionShopPurchase(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('道侣商店结算响应不完整');
  }
  const data = value as Record<string, unknown>;

  if (data.mode === 'quote') {
    const p = data.preview as Record<string, unknown>;

    if (
      p?.shopCode !== 'DAOLV' ||
      typeof p.name !== 'string' ||
      !p.name ||
      typeof p.paid !== 'string' ||
      !p.paid.trim() ||
      ![p.productId, p.buyCount, p.granted].every(n => typeof n === 'number' && Number.isSafeInteger(n) && n > 0) ||
      !isShopPurchaseReference(data.reference) ||
      [...('/道侣商店兑换 确认 ' + data.reference)].length > 80
    ) {
      throw new Error('道侣商店报价无效');
    }

    return {
      mode: 'quote' as const,
      reference: data.reference,
      productId: p.productId as number,
      name: p.name,
      paid: p.paid,
      count: p.buyCount as number,
      grantQuantity: p.granted as number
    };
  }
  if (data.mode === 'preview') {
    return { mode: 'preview' as const, ...parseBackendCompanionShopPreview(data) };
  }
  if (
    data.mode !== 'result' ||
    typeof data.name !== 'string' ||
    typeof data.paid !== 'string' ||
    ![data.granted, data.buyCount].every(value => typeof value === 'number' && Number.isSafeInteger(value) && value > 0)
  ) {
    throw new Error('道侣商店结算响应不完整');
  }

  return { mode: 'result' as const, name: data.name, paid: data.paid, granted: data.granted as number, buyCount: data.buyCount as number };
}
