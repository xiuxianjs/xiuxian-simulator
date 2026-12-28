import { formatGameTime } from '@src/utils/gameTime';
import type { BackendSponsorOrder } from '@src/api/bot/sponsor-payment';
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
  })[status] ?? '结果待核对';

const paymentEntryExpired = (order: BackendSponsorOrder) => order.status === 'PENDING' &&
  !order.payTime &&
  (order.canPay === false ||
    (order.canPay === undefined &&
      typeof order.createdAt === 'string' &&
      Number.isFinite(Date.parse(order.createdAt)) &&
      Date.now() - Date.parse(order.createdAt) >= 5 * 60 * 1000));
const resolutionText: Record<string, string> = {
  awaiting_payment: '已结束，额度已释放，可重新购买',
  closed: '已结束，额度已释放，可重新购买',
  refund_pending: '退款处理中，将原路退回，不再发奖',
  refunded: '已原路退款'
};
const canResumeOrder = (order: BackendSponsorOrder) => order.status === 'PENDING' && !order.payTime && !paymentEntryExpired(order) && !order.resolutionState;

const orderStatusText = (order: BackendSponsorOrder) => {
  if (order.resolutionState && Object.hasOwn(resolutionText, order.resolutionState)) {
    return resolutionText[order.resolutionState];
  }

  if (order.resolutionState || (order.status === 'PENDING' && order.payTime)) {
    return '结果待核对';
  }

  return paymentEntryExpired(order) ? '支付入口已过期，关单及预留释放待确认' : statusText(order.status);
};

const queryOrder = (orderNo: string) => ({ label: '查询原订单', command: '/查询充值订单 ' + orderNo, autoEnter: false });
const orderCard = (order: BackendSponsorOrder, detail: boolean) => {
  const paid = order.status === 'PAID' || order.status === 'SUCCESS' || Boolean(order.payTime);
  const amount = order.crystalFen ? (order.crystalFen / 100).toFixed(2) + ' 创世结晶' : '¥' + (order.payAmount / 100).toFixed(2);
  const status = orderStatusText(order);
  const lines = [
    '状态：' + status,
    '商品：' + (order.packageName ?? (order.orderNo.startsWith('GX') ? '创世结晶储值' : '名称暂未获取')),
    '订单号：' + order.orderNo,
    ...(order.giftRecipient ? ['赠送给：#' + order.giftRecipient] : []),
    (paid ? '实付：' : '订单金额：') + amount,
    ...(order.payTime ? ['支付时间：' + formatGameTime(order.payTime)] : paid ? ['支付时间：暂未获取'] : []),
    ...(canResumeOrder(order) && order.expiresAt ? ['支付截止：' + formatGameTime(order.expiresAt)] : [])
  ];

  if (order.status === 'SUCCESS' && !order.resolutionState) {
    lines.push(order.giftRecipient ? '奖励：已发放给对方' : '奖励：已发放');
  } else if (order.status === 'PAID' && !order.resolutionState) {
    lines.push('奖励：待发放');
  } else if (canResumeOrder(order)) {
    lines.push('奖励：付款成功后发放');
  }

  return createQuoteMarkdown(lines, [
    { ...queryOrder(order.orderNo), label: detail ? '刷新结果' : '查看详情' },
    ...(canResumeOrder(order) ? [{ label: '继续支付', command: '/继续支付 ' + order.orderNo, autoEnter: false }] : [])
  ]);
};

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const bid = e.UserId;
  const isPrivate = isPrivateEvent(e);
  const footer = [
    { label: '我的订单', command: '/我的订单', autoEnter: false },
    { label: '返回充值', command: '/充值', autoEnter: false },
    { label: '返回权益', command: '/我的权益', autoEnter: false }
  ];
  const input = e.MessageText.trim().replace(/^[/#＃!！]?/, '');
  const match = input.match(/^(查询充值订单|继续支付)\s+([A-Za-z0-9_-]{1,128})$/);
  const currentOrder = match?.[2];
  let currentPage = 1;
  const send = async (text: string, refreshLabel = '刷新本页') => {
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '我的订单',
        content: Format.createMarkdown().addText(text),
        footer: !isPrivate
          ? []
          : [currentOrder ? queryOrder(currentOrder) : { label: refreshLabel, command: '/我的订单 ' + currentPage, autoEnter: false }, ...footer]
      })
    );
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

    if (/^(查询充值订单|继续支付)/.test(input)) {
      if (!match) {
        await send('请从订单列表选择原订单，或发送 /查询充值订单 订单号。');

        return;
      }
      const orderNo = match[2];
      const order = await getPaymentOrder(bid, uid, orderNo);

      if (order.orderNo !== orderNo) {
        throw new Error('原订单回执不一致');
      }
      const md = Format.createMarkdown().addBlockquote(orderCard(order, true));

      if (order.status === 'SUCCESS' && !order.resolutionState && order.giftRecipient) {
        md.addNewline().addText('赠送成功，权益已发放给对方。');
      } else if (order.status === 'SUCCESS' && !order.resolutionState && order.orderNo.startsWith('GX')) {
        md.addNewline().addText('创世结晶已到账。');
      } else if (order.status === 'SUCCESS' && !order.resolutionState) {
        try {
          const receipt = await getBackendNormalPaymentSettlement(bid, uid, orderNo);

          if (receipt.orderNo !== orderNo) {
            throw new Error('到账明细与订单不一致');
          }
          md.addBlockquote(buildRechargeSuccessContent(receipt));
        } catch {
          md.addNewline().addText('订单已完成，到账明细暂未获取，请查看权益与储物袋，或保留订单号联系运营。');
        }
      }
      if (
        match[1] !== '继续支付' ||
        order.status !== 'PENDING' ||
        order.resolutionState ||
        order.payTime ||
        order.canPay === false ||
        !paymentEntryExpired(order)
      ) {
        await message.send(FormatGui({ isPrivate, bid, title: '订单详情', content: md, footer }));
      }
      if (match[1] === '继续支付' && order.status === 'PENDING' && !order.resolutionState && !order.payTime && order.canPay !== false) {
        const checkout = parseBackendNormalCheckout(
          await requestBackend(bid, 'get_players_id_payments_orders_orderNo_checkout', { path: { id: uid, orderNo } })
        );

        if (
          checkout.order.orderNo !== orderNo ||
          checkout.order.payAmount !== order.payAmount ||
          checkout.order.payTime ||
          checkout.order.canPay === false ||
          checkout.order.crystalFen ||
          checkout.order.resolutionState ||
          paymentEntryExpired(order)
        ) {
          throw new Error('原订单收银台回执不一致');
        }
        const checkoutContent = Format.createMarkdown()
          .addText('状态：待支付 · 原订单')
          .addNewline()
          .addText(`商品：${checkout.packageName}`)
          .addNewline()
          .addText(`待支付：¥${(checkout.order.payAmount / 100).toFixed(2)}`)
          .addNewline()
          .addText(`订单号：${orderNo}`)
          .addNewline()
          .addText('方式：现金扫码，请使用下方二维码。');

        if (order.expiresAt) {
          checkoutContent.addNewline().addText('支付截止：' + formatGameTime(order.expiresAt));
        }
        if (checkout.rewards?.length) {
          checkoutContent.addNewline().addText('套餐奖励：' + checkout.rewards.join('、'));
        }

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
          await send(`状态：结果待核对。原订单 ${orderNo} 的支付二维码未确认送达，请查询原订单。`);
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
    currentPage = page;
    const data = await getPaymentOrders(bid, uid, page);
    const totalPages = Math.max(1, Math.ceil(data.total / 5));

    if (page > totalPages) {
      currentPage = totalPages;
      await send(`订单共 ${totalPages} 页，请查看末页。`, '查看末页');

      return;
    }
    const md = Format.createMarkdown();

    if (data.items.length) {
      md.addText('状态：仅未付款且在有效期内的订单可恢复支付').addNewline();
    }
    if (!data.items.length) {
      md.addText(data.total ? '本页没有订单，请返回上一页。' : '状态：暂无订单');
    }
    for (const order of data.items) {
      md.addBlockquote(orderCard(order, false));
    }
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '我的订单',
        content: md,
        nav: { current: page, total: totalPages, count: data.total, command: '/我的订单 {page}', autoEnter: false },
        footer: [{ label: '刷新本页', command: '/我的订单 ' + page, autoEnter: false }, ...footer.slice(1)]
      })
    );
    success = true;
  } catch (error) {
    logger.error('订单查询失败:', error);
    await send(
      error instanceof CheckoutPromotionDecodeError
        ? error.message
        : (getCommandBusinessErrorMessage(error) ??
            (currentOrder ? '状态：结果待核对。订单信息暂未获取，请查询原订单。' : '状态：订单列表加载失败，请刷新本页。'))
    );
  } finally {
    trackFeatureOutcome(e, success, startedAt);
  }
});
