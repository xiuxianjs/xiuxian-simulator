import { requestBackend, writeContext } from './client';
import type { BackendRequestContext } from './context';
import { parsePeriodicPackReceipt } from './recharge-periodic-packs';

type Row = Record<string, unknown>;
const asRow = (value: unknown, message: string): Row => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(message);
  }

  return value as Row;
};

export type BackendSponsorOrder = { crystalFen?: number; orderNo: string; payAmount: number; status: string; createdAt?: string; resolutionState?: string };
const order = (value: unknown): BackendSponsorOrder => {
  const data = asRow(value, '支付订单响应不完整');
  const payAmount = data.payAmount;

  if (
    typeof data.orderNo !== 'string' ||
    !data.orderNo ||
    !Number.isSafeInteger(payAmount) ||
    typeof payAmount !== 'number' ||
    payAmount < 0 ||
    (payAmount === 0 && !(typeof data.crystalFen === 'number' && Number.isSafeInteger(data.crystalFen) && data.crystalFen > 0)) ||
    typeof data.status !== 'string'
  ) {
    throw new Error('支付订单响应不完整');
  }

  return {
    orderNo: data.orderNo,
    crystalFen: typeof data.crystalFen === 'number' ? data.crystalFen : 0,
    payAmount,
    status: data.status,
    ...(typeof data.createdAt === 'string' ? { createdAt: data.createdAt } : {}),
    ...(typeof data.resolutionState === 'string' ? { resolutionState: data.resolutionState } : {})
  };
};

export type BackendSponsorCheckout = { order: BackendSponsorOrder; payUrl: string; packageName: string; promotionTexts?: string[] };

export class CheckoutPromotionDecodeError extends Error {
  constructor(readonly orderNo: string) {
    super(`原订单 ${orderNo} 的返利参与说明暂未取得，请先查询原订单，再恢复支付。`);
  }
}

export async function createBackendSponsorPayment(
  bid: string,
  uid: number,
  amountYuan: number,
  request: BackendRequestContext
): Promise<BackendSponsorCheckout> {
  const value = await requestBackend(bid, 'post_players_id_payments_orders', {
    path: { id: uid },
    body: { kind: 'sponsor', amountYuan },
    ...writeContext(request)
  });

  return parseBackendSponsorCheckout(value);
}
export function parseBackendSponsorCheckout(value: unknown): BackendSponsorCheckout {
  const data = asRow(value, '支付收银台响应不完整');

  if (typeof data.payUrl !== 'string' || !data.payUrl) {
    throw new Error('支付收银台响应不完整');
  }
  if (typeof data.packageName !== 'string' || !data.packageName) {
    throw new Error('支付收银台响应不完整');
  }
  const paymentOrder = order(data.order);

  if (paymentOrder.status !== 'PENDING') {
    throw new Error('新建赞助订单状态异常');
  }

  return { order: paymentOrder, payUrl: data.payUrl, packageName: data.packageName };
}
export async function getBackendSponsorPayment(bid: string, uid: number, orderNo: string): Promise<BackendSponsorOrder> {
  return order(await requestBackend(bid, 'get_players_id_payments_orders_orderNo', { path: { id: uid, orderNo } }));
}
export async function cancelBackendSponsorPayment(bid: string, uid: number, orderNo: string, request: BackendRequestContext): Promise<boolean> {
  const data = asRow(
    await requestBackend(bid, 'post_players_id_payments_orders_orderNo_cancel', { path: { id: uid, orderNo }, ...writeContext(request) }),
    '取消支付订单响应不完整'
  );

  if (typeof data.cancelled !== 'boolean') {
    throw new Error('取消支付订单响应不完整');
  }

  return data.cancelled;
}

export type BackendNormalPaymentSettlement = {
  orderNo: string;
  packageRewards: { spiritMilk: number; spiritStone: number; spiritCrystal: number; items: unknown[]; equipments: unknown[]; skills: unknown[] };
  bonusSpiritMilk: number;
  vipUpgrade: { oldLevel: number; newLevel: number } | null;
  newcomerDayGranted: number | null;
  monthCardExtended: boolean;
  seclusionPassActivated: boolean;
  fishingPack?: {
    sku: string;
    name: string;
    orderNo: string;
    rodIds: string[];
    coinGrant: number;
    items: { key: string; itemId: number; quantity: number; name: string; held: number }[];
  };
  spiritVein?: { days: number; dailyCrystal: number; startDate: string; endDate: string };
  periodicPack?: ReturnType<typeof parsePeriodicPackReceipt>;
  dailyTreasurePack?: {
    sku: string;
    businessDate: string;
    treasureMaps: number;
    fragments: { treasureId: number; name: string; rarity: number; quantity: number }[];
  };
};
export async function getBackendNormalPaymentSettlement(bid: string, uid: number, orderNo: string): Promise<BackendNormalPaymentSettlement> {
  return parseBackendNormalPaymentSettlement(await requestBackend(bid, 'get_players_id_payments_orders_orderNo_settlement', { path: { id: uid, orderNo } }));
}
export function parseBackendNormalPaymentSettlement(value: unknown): BackendNormalPaymentSettlement {
  const data = asRow(value, '充值结算回执不完整');
  const rewards = asRow(data.packageRewards, '充值结算回执不完整');

  for (const key of ['spiritMilk', 'spiritStone', 'spiritCrystal'] as const) {
    if (!Number.isFinite(rewards[key])) {
      throw new Error('充值结算回执不完整');
    }
  }
  for (const key of ['items', 'equipments', 'skills'] as const) {
    if (!Array.isArray(rewards[key])) {
      throw new Error('充值结算回执不完整');
    }
  }
  if (
    typeof data.orderNo !== 'string' ||
    !Number.isFinite(data.bonusSpiritMilk) ||
    typeof data.monthCardExtended !== 'boolean' ||
    typeof data.seclusionPassActivated !== 'boolean'
  ) {
    throw new Error('充值结算回执不完整');
  }
  const vip = data.vipUpgrade === undefined || data.vipUpgrade === null ? null : asRow(data.vipUpgrade, '充值结算回执不完整');

  if (vip && (!Number.isInteger(vip.oldLevel) || !Number.isInteger(vip.newLevel))) {
    throw new Error('充值结算回执不完整');
  }
  const spiritVein = data.spiritVein === undefined || data.spiritVein === null ? undefined : asRow(data.spiritVein, '灵脉租契回执不完整');
  const daily = data.dailyTreasurePack === undefined || data.dailyTreasurePack === null ? undefined : asRow(data.dailyTreasurePack, '每日礼包回执不完整');
  const fishing = data.fishingPack === undefined || data.fishingPack === null ? undefined : asRow(data.fishingPack, '垂钓礼包回执不完整');
  let fishingPack: BackendNormalPaymentSettlement['fishingPack'];

  if (fishing) {
    if (
      typeof fishing.sku !== 'string' ||
      typeof fishing.name !== 'string' ||
      fishing.orderNo !== data.orderNo ||
      !Number.isSafeInteger(fishing.coinGrant) ||
      Number(fishing.coinGrant) < 0 ||
      !Array.isArray(fishing.rodIds) ||
      fishing.rodIds.some(id => typeof id !== 'string' || !/^[A-Za-z0-9_.:-]{1,40}$/.test(id)) ||
      !Array.isArray(fishing.items)
    ) {
      throw new Error('垂钓礼包回执不完整');
    }
    const items = fishing.items.map(value => {
      const item = asRow(value, '垂钓礼包到账物资不完整');

      if (
        typeof item.key !== 'string' ||
        typeof item.name !== 'string' ||
        !Number.isSafeInteger(item.itemId) ||
        Number(item.itemId) < 1 ||
        !Number.isSafeInteger(item.quantity) ||
        Number(item.quantity) < 1 ||
        !Number.isSafeInteger(item.held) ||
        Number(item.held) < 0
      ) {
        throw new Error('垂钓礼包到账物资不完整');
      }

      return { key: item.key, itemId: item.itemId as number, quantity: item.quantity as number, name: item.name, held: item.held as number };
    });

    fishingPack = {
      sku: fishing.sku,
      name: fishing.name,
      orderNo: fishing.orderNo,
      rodIds: fishing.rodIds as string[],
      coinGrant: fishing.coinGrant as number,
      items
    };
  }

  if (
    daily &&
    (!['small', 'medium', 'large', 'all'].includes(String(daily.sku)) ||
      typeof daily.businessDate !== 'string' ||
      !Number.isFinite(Date.parse(daily.businessDate)) ||
      !Number.isSafeInteger(daily.treasureMaps) ||
      Number(daily.treasureMaps) < 0 ||
      !Array.isArray(daily.fragments))
  ) {
    throw new Error('每日礼包回执不完整');
  }
  const fragments = daily
    ? (daily.fragments as unknown[]).map(value => {
        const f = asRow(value, '每日礼包赠片回执不完整');

        if (
          !Number.isSafeInteger(f.treasureId) ||
          typeof f.name !== 'string' ||
          !Number.isSafeInteger(f.rarity) ||
          Number(f.rarity) < 4 ||
          Number(f.rarity) > 6 ||
          !Number.isSafeInteger(f.quantity) ||
          Number(f.quantity) < 1
        ) {
          throw new Error('每日礼包赠片回执不完整');
        }

        return { treasureId: f.treasureId as number, name: f.name, rarity: f.rarity as number, quantity: f.quantity as number };
      })
    : [];

  if (
    spiritVein &&
    (!Number.isSafeInteger(spiritVein.days) ||
      Number(spiritVein.days) <= 0 ||
      !Number.isSafeInteger(spiritVein.dailyCrystal) ||
      Number(spiritVein.dailyCrystal) <= 0 ||
      typeof spiritVein.startDate !== 'string' ||
      !Number.isFinite(Date.parse(spiritVein.startDate)) ||
      typeof spiritVein.endDate !== 'string' ||
      !Number.isFinite(Date.parse(spiritVein.endDate)))
  ) {
    throw new Error('灵脉租契回执不完整');
  }

  return {
    orderNo: data.orderNo,
    packageRewards: {
      spiritMilk: rewards.spiritMilk as number,
      spiritStone: rewards.spiritStone as number,
      spiritCrystal: rewards.spiritCrystal as number,
      items: rewards.items as unknown[],
      equipments: rewards.equipments as unknown[],
      skills: rewards.skills as unknown[]
    },
    bonusSpiritMilk: data.bonusSpiritMilk as number,
    vipUpgrade: vip ? { oldLevel: vip.oldLevel as number, newLevel: vip.newLevel as number } : null,
    newcomerDayGranted: Number.isInteger(data.newcomerDayGranted) ? (data.newcomerDayGranted as number) : null,
    monthCardExtended: data.monthCardExtended,
    seclusionPassActivated: data.seclusionPassActivated,
    ...(fishingPack ? { fishingPack } : {}),
    ...(data.periodicPack === undefined || data.periodicPack === null ? {} : { periodicPack: parsePeriodicPackReceipt(data.periodicPack) }),
    ...(daily
      ? { dailyTreasurePack: { sku: daily.sku as string, businessDate: daily.businessDate as string, treasureMaps: daily.treasureMaps as number, fragments } }
      : {}),
    ...(spiritVein
      ? {
          spiritVein: {
            days: spiritVein.days as number,
            dailyCrystal: spiritVein.dailyCrystal as number,
            startDate: spiritVein.startDate as string,
            endDate: spiritVein.endDate as string
          }
        }
      : {})
  };
}

export async function createBackendNormalPayment(bid: string, uid: number, packageId: number, request: BackendRequestContext): Promise<BackendSponsorCheckout> {
  const value = await requestBackend(bid, 'post_players_id_payments_orders', {
    path: { id: uid },
    body: { kind: 'package', packageId },
    ...writeContext(request)
  });

  return parseBackendNormalCheckout(value);
}
export function parseBackendNormalCheckout(value: unknown): BackendSponsorCheckout {
  const data = asRow(value, '支付收银台响应不完整');

  if (typeof data.payUrl !== 'string' || !data.payUrl) {
    throw new Error('支付收银台响应不完整');
  }
  if (typeof data.packageName !== 'string' || !data.packageName) {
    throw new Error('支付收银台响应不完整');
  }
  const paymentOrder = order(data.order);

  if (paymentOrder.status !== 'PENDING') {
    throw new Error('新建充值订单状态异常');
  }
  const promotionTexts = data.promotionTexts;

  if (
    (promotionTexts === undefined && /^T[DP]/.test(paymentOrder.orderNo)) ||
    (promotionTexts !== undefined &&
      (!Array.isArray(promotionTexts) || !promotionTexts.length || promotionTexts.some(line => typeof line !== 'string' || !line.trim())))
  ) {
    throw new CheckoutPromotionDecodeError(paymentOrder.orderNo);
  }

  return {
    order: paymentOrder,
    payUrl: data.payUrl,
    packageName: data.packageName,
    ...(promotionTexts === undefined ? {} : { promotionTexts: promotionTexts as string[] })
  };
}
export async function createBackendLimitedEventPayment(
  bid: string,
  uid: number,
  subActivityId: number,
  tierLevel: number,
  request: BackendRequestContext
): Promise<BackendSponsorCheckout> {
  const value = await requestBackend(bid, 'post_players_id_payments_orders', {
    path: { id: uid },
    body: { kind: 'limited_event', subActivityId, tierLevel },
    ...writeContext(request)
  });

  return parseBackendLimitedEventCheckout(value);
}
export function parseBackendLimitedEventCheckout(value: unknown): BackendSponsorCheckout {
  const data = asRow(value, '支付收银台响应不完整');

  if (typeof data.payUrl !== 'string' || !data.payUrl) {
    throw new Error('支付收银台响应不完整');
  }
  if (typeof data.packageName !== 'string' || !data.packageName) {
    throw new Error('支付收银台响应不完整');
  }

  return { order: order(data.order), payUrl: data.payUrl, packageName: data.packageName };
}
export async function getBackendLimitedEventPaymentSettlement(
  bid: string,
  uid: number,
  orderNo: string
): Promise<{ packageName: string; rewardTexts: string[]; vipUpgrade: { oldLevel: number; newLevel: number } | null }> {
  return parseBackendLimitedEventSettlement(
    await requestBackend(bid, 'get_players_id_payments_orders_orderNo_limited_event_settlement', { path: { id: uid, orderNo } })
  );
}
export function parseBackendLimitedEventSettlement(value: unknown): {
  packageName: string;
  rewardTexts: string[];
  vipUpgrade: { oldLevel: number; newLevel: number } | null;
} {
  const data = asRow(value, '活动充值结算回执不完整');

  if (typeof data.packageName !== 'string' || !Array.isArray(data.rewardTexts) || !data.rewardTexts.every(x => typeof x === 'string')) {
    throw new Error('活动充值结算回执不完整');
  }
  const vip = data.vipUpgrade === undefined || data.vipUpgrade === null ? null : asRow(data.vipUpgrade, '活动充值结算回执不完整');

  if (vip && (!Number.isInteger(vip.oldLevel) || !Number.isInteger(vip.newLevel))) {
    throw new Error('活动充值结算回执不完整');
  }

  return {
    packageName: data.packageName,
    rewardTexts: data.rewardTexts,
    vipUpgrade: vip ? { oldLevel: vip.oldLevel as number, newLevel: vip.newLevel as number } : null
  };
}

export function parseRobotLimitedEventPaymentState(value: unknown) {
  const data = asRow(value, '活动支付状态响应不完整');
  const paymentOrder = order(data.order);

  if (typeof data.timedOut !== 'boolean' || (data.timedOut && typeof data.cancelled !== 'boolean')) {
    throw new Error('活动支付状态响应不完整');
  }

  return {
    order: paymentOrder,
    timedOut: data.timedOut,
    receipt: paymentOrder.status === 'SUCCESS' ? parseBackendLimitedEventSettlement(data.receipt) : undefined
  };
}

export function parseRobotSponsorPaymentState(value: unknown) {
  const data = asRow(value, '赞助支付状态响应不完整');
  const paymentOrder = order(data.order);

  if (typeof data.timedOut !== 'boolean' || (data.timedOut && typeof data.cancelled !== 'boolean')) {
    throw new Error('赞助支付状态响应不完整');
  }

  return { order: paymentOrder, timedOut: data.timedOut };
}
