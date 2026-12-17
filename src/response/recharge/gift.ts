import { parseBackendNormalCheckout } from '@src/api/bot/sponsor-payment';
import { detailBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import type { GameEvent } from '@src/types/event';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';
import type { Next } from 'alemonjs';
import { presentPaymentCheckout } from './checkoutFlow';

export const giftProducts = ['月卡', '闭关卡', '灵脉'];
const back = { label: '返回充值', command: '/充值', autoEnter: false };
const orders = { label: '我的订单', command: '/我的订单', autoEnter: false };

export function parseGift(value: unknown) {
  const row = value as { kind?: string; checkout?: unknown; recipient: number; name: string; product?: string; days: number; price: number; ref: string };

  if (row?.kind === 'checkout') {
    const checkout = parseBackendNormalCheckout(row.checkout);

    if (!checkout.order.giftRecipient || !/^GF[a-f0-9]{32}$/.test(checkout.order.orderNo)) {
      throw new Error('赠送订单无效');
    }

    return { kind: 'checkout' as const, checkout };
  }
  if (
    row?.kind !== 'gift' ||
    !Number.isSafeInteger(row.recipient) ||
    row.recipient <= 0 ||
    typeof row.name !== 'string' ||
    !row.name.trim() ||
    /[\r\n]/.test(row.name)
  ) {
    throw new Error('接收人无效');
  }
  if (
    !row.product ||
    !giftProducts.includes(row.product) ||
    !Number.isSafeInteger(row.price) ||
    row.price <= 0 ||
    !Number.isSafeInteger(row.days) ||
    row.days <= 0 ||
    !/^r1_[a-z0-9]+_gf_[a-z0-9]+_[a-f0-9]{24}$/.test(row.ref) ||
    [...('/赠送 确认 ' + row.ref)].length > 80
  ) {
    throw new Error('赠送预览无效');
  }

  return { ...row, kind: 'gift' as const };
}

export async function presentGift(e: GameEvent, next: Next) {
  const [message] = useMessage();
  const isPrivate = isPrivateEvent(e);
  const bid = e.UserId;
  const feedback = async (text: string) => {
    await message.send(
      detailBubble({ isPrivate, bid, bar: false, title: '赠送特权', groups: [{ lines: [text] }], footer: isPrivate ? [orders, back] : [back] })
    );
  };

  if (!isPrivate) {
    return feedback('赠送特权仅支持私聊，请私聊发送 /赠送 玩家UID。');
  }
  try {
    const response = await runRobotBusiness(e, 'normal.payment-gift', { input: e.MessageText }, parseGift, next, reply => feedback(reply.text));

    if (response.handled) {
      return;
    }
    const data = response.data;

    if (data.kind === 'checkout') {
      await presentPaymentCheckout(e, data.checkout, next, feedback, [orders, back]);

      return;
    }
    const base = '/赠送 ' + data.recipient;
    const recipient = { title: data.name, id: data.recipient, suffix: '· 接收人' };

    await message.send(
      detailBubble({
        isPrivate,
        bid,
        bar: false,
        title: `赠送${data.product} · ${data.days} 天`,
        groups: [
          { ...recipient, lines: ['权益、赠品和充值进度均归对方。'] },
          {
            plain: true,
            lines: [{ bold: '应付 ¥' + (data.price / 100).toFixed(2) }],
            lineActions: [[{ label: '前往支付', command: '/赠送 确认 ' + data.ref, autoEnter: false }]]
          }
        ],
        footer: [{ label: '重新选择', command: base, autoEnter: false }, back]
      })
    );
  } catch {
    await feedback('赠送结果暂未确认，请先查看我的订单，避免重复支付。');
  }
}
