import { buildBubble, confirmBubble } from '@src/response/presentation';
import { publishMarketListing } from '@src/expose/market-events';
import type { GameEvent } from '@src/types/event';

export const saleRef = /^r1_[a-z0-9]{1,13}_ml_[a-z0-9]{1,13}_[a-f0-9]{24}$/;
export const saleBack = { label: '返回珍宝楼', command: '/珍宝楼' };
export const listings = { label: '我的上架', command: '/我的上架' };
export function saleStatus(text: string) {
  if (/待核对|暂时不可用|超时|内部错误|响应不完整/.test(text)) {
    return '结果待核对';
  }
  if (/锁定/.test(text)) {
    return '物品已锁定';
  }
  if (/数量不足|数量最多/.test(text)) {
    return '数量不足';
  }
  if (/单价|价格/.test(text)) {
    return '价格不符';
  }
  if (/上架中的物品最多|名额/.test(text)) {
    return '名额已满';
  }
  if (/灵晶不足/.test(text)) {
    return '手续费不足';
  }
  if (/失效|已变化/.test(text)) {
    return '确认已失效';
  }

  return '上架未完成';
}
export function saleView(e: GameEvent, value: unknown, confirm: boolean) {
  const result = value as {
    sale: {
      name: string;
      id: number;
      category: string;
      quantity: number;
      available?: number;
      unitPrice: number;
      total: number;
      fee: number;
      slots: number;
      limit: number;
    };
    range?: { minPrice: number; maxPrice: number };
    reference: string;
    listingId: number;
    message: string;
  };
  const q = result?.sale;

  if (
    !q ||
    typeof q.name !== 'string' ||
    typeof q.category !== 'string' ||
    ![q.id, q.quantity, q.unitPrice, q.total, q.fee, q.slots, q.limit].every(Number.isSafeInteger) ||
    (confirm ? !Number.isSafeInteger(result.listingId) || result.listingId < 1 || !result.message : !saleRef.test(result.reference))
  ) {
    throw new Error('上架响应不完整');
  }
  const frame = { bid: e.UserId, isPrivate: e.isPrivate ?? false, title: '交易上架' };
  const target = [
    q.name + ' #' + q.id,
    ...(q.available === undefined ? [] : ['可上架数量：' + q.available]),
    '上架数量：' + q.quantity,
    ...(!confirm && result.range ? ['单价范围：' + result.range.minPrice + '～' + result.range.maxPrice + ' 灵晶'] : []),
    '单价：' + q.unitPrice + ' 灵晶'
  ];
  const costs = ['总价：' + q.total + ' 灵晶', '手续费：' + q.fee + ' 灵晶'];

  if (!confirm) {
    return confirmBubble({
      ...frame,
      target: [...target, '已用名额：' + q.slots + '/' + q.limit, '确认有效期：60秒'],
      costs,
      actions: [{ label: '确认上架', command: '/交易上架 确认 ' + result.reference, autoEnter: false }],
      back: { label: '取消并返回珍宝楼', command: saleBack.command }
    });
  }
  publishMarketListing(result.listingId, q.category, q.unitPrice, q.quantity);

  return buildBubble({
    ...frame,
    sections: [{ lines: ['状态：上架成功', '上架后锁定180秒', '上架ID：' + result.listingId, ...target, ...costs] }],
    footer: [listings, saleBack]
  });
}
