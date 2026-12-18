import { trackFeatureOutcome } from '@src/response/mwFeatureTrack';
import { requestBackend } from '@src/api/bot/client';
import { getPaymentOrder, getPaymentOrders } from '@src/api/bot/payment-orders';
import { parseBackendRechargeRights } from '@src/api/bot/recharge-rights-queries';
import { CheckoutPromotionDecodeError, getBackendNormalPaymentSettlement, parseBackendNormalCheckout } from '@src/api/bot/sponsor-payment';
import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';
import { Format, logger, onResponse, useEvent } from 'alemonjs';
import { sendPaymentQr } from '../paymentQr';
import { buildRechargeSuccessContent } from '../paymentView';

const statusText = (status: string) => ({
    PENDING: '待支付',
    PAID: '已支付，待发放',
    SUCCESS: '已完成',
    TIMEOUT: '支付入口已超时，关单及预留释放待确认',
    FAILED: '支付失败',
    CANCELLED: '已取消',
    REFUND: '已退款'
  })[status] ?? status;

const paymentEntryExpired = (order: { status: string; createdAt?: string }) => order.status === 'PENDING' &&
  typeof order.createdAt === 'string' &&
  Number.isFinite(Date.parse(order.createdAt)) &&
  Date.now() - Date.parse(order.createdAt) >= 5 * 60 * 1000;
const resolutionText: Record<string, string> = {
  awaiting_payment: '已结束，额度已释放，可重新购买',
  closed: '已结束，额度已释放，可重新购买',
  refund_pending: '退款处理中，将原路退回，不再发奖',
  refunded: '已原路退款'
};
const hasFinalResolution = (order: { resolutionState?: string }) => Boolean(order.resolutionState && Object.hasOwn(resolutionText, order.resolutionState));
const canResumeOrder = (order: { status: string; createdAt?: string; resolutionState?: string }) => order.status === 'PENDING' && !paymentEntryExpired(order) && !hasFinalResolution(order);

const orderStatusText = (order: { status: string; createdAt?: string; resolutionState?: string }) => {
  if (order.resolutionState && Object.hasOwn(resolutionText, order.resolutionState)) {
    return resolutionText[order.resolutionState];
  }

  return paymentEntryExpired(order) ? '支付入口已过期，关单及预留释放待确认' : statusText(order.status);
};

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const bid = e.UserId;
  const isPrivate = isPrivateEvent(e);
  const footer = [
    { label: '返回权益', command: '/我的权益', autoEnter: false },
    { label: '我的订单', command: '/我的订单', autoEnter: false }
  ];
  const send = async (text: string) => {
    await message.send(FormatGui({ isPrivate, bid, title: '我的订单', content: Format.createMarkdown().addText(text), footer }));
  };

  if (!isPrivate) {
    await send('订单和支付详情仅支持私聊，请在私聊中发送 /我的订单。');

    return;
  }
  const startedAt = performance.now();
  let success = false;

  try {
    // Resolve the platform identity and existing entry guards before any player-scoped read.
    const entry = await runRobotBusiness(e, 'membership.rights', {}, parseBackendRechargeRights, next, reply => send(reply.text), undefined, undefined, false);

    if (entry.handled) {
      return;
    }
    const uid = e.uid as number;
    const input = e.MessageText.trim().replace(/^[/#＃!！]?/, '');
    const match = input.match(/^(查询充值订单|继续支付)\s+([A-Za-z0-9_-]{1,128})$/);

    if (/^(查询充值订单|继续支付)/.test(input)) {
      if (!match) {
        await send('请从订单列表选择原订单，或发送 /查询充值订单 订单号。');

        return;
      }
      const orderNo = match[2];
      const order = await getPaymentOrder(bid, uid, orderNo);
      const md = Format.createMarkdown().addBlockquote(
        createQuoteMarkdown(
          [
            `订单号：${order.orderNo}`,
            ...(order.giftRecipient ? ['赠送给：#' + order.giftRecipient] : []),
            order.crystalFen ? '结晶支付：' + (order.crystalFen / 100).toFixed(2) : `支付：¥${(order.payAmount / 100).toFixed(2)}`,
            `状态：${orderStatusText(order)}`
          ],
          [
            { label: '刷新结果', command: `/查询充值订单 ${orderNo}`, autoEnter: false },
            ...(canResumeOrder(order) ? [{ label: '继续支付', command: `/继续支付 ${orderNo}`, autoEnter: false }] : [])
          ]
        )
      );

      if (order.status === 'SUCCESS' && order.giftRecipient) {
        md.addNewline().addText('赠送成功，权益已发放给对方。');
      } else if (order.status === 'SUCCESS' && order.orderNo.startsWith('GX')) {
        md.addNewline().addText('创世结晶已到账。');
      } else if (order.status === 'SUCCESS') {
        try {
          md.addBlockquote(buildRechargeSuccessContent(await getBackendNormalPaymentSettlement(bid, uid, orderNo)));
        } catch {
          md.addNewline().addText('订单已完成，到账明细暂未获取，请查看权益与储物袋，或保留订单号联系运营。');
        }
      }
      if (match[1] !== '继续支付' || order.status !== 'PENDING' || hasFinalResolution(order) || !paymentEntryExpired(order)) {
        await message.send(FormatGui({ isPrivate, bid, title: '订单详情', content: md, footer }));
      }
      if (match[1] === '继续支付' && order.status === 'PENDING' && !hasFinalResolution(order)) {
        const checkout = parseBackendNormalCheckout(
          await requestBackend(bid, 'get_players_id_payments_orders_orderNo_checkout', { path: { id: uid, orderNo } })
        );

        if (checkout.order.orderNo !== orderNo) {
          throw new Error('原订单收银台回执不一致');
        }
        const checkoutContent = Format.createMarkdown()
          .addText(`商品：${checkout.packageName}`)
          .addNewline()
          .addText(`支付：¥${(checkout.order.payAmount / 100).toFixed(2)}`)
          .addNewline()
          .addText(`订单号：${orderNo}`)
          .addNewline()
          .addText('说明：请使用下方支付二维码。');

        if (checkout.couponLine) {
          checkoutContent.addNewline().addText(checkout.couponLine);
        }
        if (orderNo.startsWith('GX')) {
          checkoutContent.addNewline().addText('请在外部浏览器打开').addLink('支付链接', checkout.payUrl);
        }
        if (checkout.promotionTexts) {
          checkoutContent.addNewline().addBlockquote(createQuoteMarkdown(['本订单返利参与说明', ...checkout.promotionTexts]));
        }

        await message.send(
          FormatGui({
            isPrivate,
            bid,
            title: '继续支付',
            content: checkoutContent,

            footer: [{ label: '查询订单', command: `/查询充值订单 ${orderNo}`, autoEnter: false }, ...footer]
          })
        );
        try {
          await sendPaymentQr(message, checkout);
          success = true;
        } catch {
          await send(`原订单 ${orderNo} 的支付二维码未确认送达，请从我的订单重试。`);
        }
      } else {
        success = match[1] === '查询充值订单';
      }

      return;
    }
    const pageMatch = input.match(/^我的订单(?:\s+(\d+))?$/);
    const page = Number(pageMatch?.[1] ?? 1);

    if (!pageMatch || !Number.isSafeInteger(page) || page < 1) {
      await send('页码应为正整数，例如 /我的订单 1。');

      return;
    }
    const data = await getPaymentOrders(bid, uid, page);
    const totalPages = Math.max(1, Math.ceil(data.total / 5));

    if (page > totalPages) {
      await send(`订单共 ${totalPages} 页，请返回我的订单重新选择页码。`);

      return;
    }
    const md = Format.createMarkdown();

    if (!data.items.length) {
      md.addText(data.total ? '本页没有订单，请返回上一页。' : '状态：暂无订单');
    }
    for (const order of data.items) {
      md.addBlockquote(
        createQuoteMarkdown(
          [
            `订单号：${order.orderNo}`,
            ...(order.giftRecipient ? ['赠送给：#' + order.giftRecipient] : []),
            order.crystalFen ? '结晶支付：' + (order.crystalFen / 100).toFixed(2) : `支付：¥${(order.payAmount / 100).toFixed(2)}`,
            `状态：${orderStatusText(order)}`
          ],
          [
            { label: '查看结果', command: `/查询充值订单 ${order.orderNo}`, autoEnter: false },
            ...(canResumeOrder(order) ? [{ label: '继续支付', command: `/继续支付 ${order.orderNo}`, autoEnter: false }] : [])
          ]
        )
      );
    }
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '我的订单',
        content: md,
        nav: { current: page, total: totalPages, count: data.total, command: '/我的订单 {page}', autoEnter: false },
        footer: data.total
          ? footer
          : [
              { label: '查看充值商品', command: '/充值', autoEnter: false },
              { label: '返回权益', command: '/我的权益', autoEnter: false }
            ]
      })
    );
    success = true;
  } catch (error) {
    logger.error('订单查询失败:', error);
    await send(
      error instanceof CheckoutPromotionDecodeError
        ? error.message
        : (getCommandBusinessErrorMessage(error) ?? '订单信息暂未获取。请从我的订单查询原订单；本次操作不会重新创建订单。')
    );
  } finally {
    trackFeatureOutcome(e, success, startedAt);
  }
});
