import { detailBubble } from '@src/response/presentation';
import { parseRobotNormalPaymentState } from '@src/api/bot/normal-payment';
import { requestRobotBusiness } from '@src/api/bot/robot-business';
import type { BackendSponsorCheckout } from '@src/api/bot/sponsor-payment';
import { finishRobotBusiness } from '@src/response/robotBusiness';
import type { GameEvent } from '@src/types/event';
import { createQuoteMarkdown, FormatGui, type GuiButton } from '@src/utils/messageHelper';
import { useMessage } from '@src/utils/useMessage';
import { Format, logger, ResultCode, type Next } from 'alemonjs';
import { sendPaymentQr } from './paymentQr';
import { buildRechargeSuccessContent } from './paymentView';

const POLL_INTERVAL_MS = 10 * 1000;
const TIMEOUT_MS = 5 * 60 * 1000;

/** One checkout/QR/poll path for normal, daily and fishing packs. */
export async function presentPaymentCheckout(
  e: GameEvent,
  checkout: BackendSponsorCheckout,
  parentNext: Next,
  feedback: (text: string) => Promise<void>,
  navigation: GuiButton[] = [
    { label: '返回权益', command: '/我的权益', autoEnter: false },
    { label: '我的订单', command: '/我的订单', autoEnter: false },
    { label: '返回充值', command: '/充值', autoEnter: false }
  ]
) {
  const [client] = useMessage();
  const message = {
    send: async (body: Parameters<typeof client.send>[0]) => {
      const receipts = await client.send(body);

      if (!receipts.length || receipts.some(receipt => receipt.code !== ResultCode.Ok)) {
        throw new Error('支付消息未确认送达');
      }

      return receipts;
    }
  };
  const bid = e.UserId;
  const isPrivate = true;
  const { orderNo } = checkout.order;
  const { packageName } = checkout;
  const yuan = (checkout.order.payAmount / 100).toFixed(2);

  const funding = orderNo.startsWith('GX');
  const gift = checkout.order.giftRecipient;
  const query = { label: '订单详情', command: `/查询充值订单 ${orderNo}`, autoEnter: false };
  const pending = async (reason: string) => {
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '充值购买',
        content: Format.createMarkdown()
          .addText(reason)
          .addNewline()
          .addText('订单号：' + orderNo),
        footer: [query, ...navigation]
      })
    );
  };

  if (gift) {
    await message.send(
      detailBubble({
        isPrivate,
        bid,

        bar: false,
        title: '扫码支付 · ¥' + yuan,
        groups: [{ title: packageName, lines: [], actions: [query, { label: '刷新二维码', command: `/继续支付 ${orderNo}`, autoEnter: false }] }],
        footer: navigation
      })
    );
  } else {
    const content = Format.createMarkdown().addBlockquote(
      createQuoteMarkdown(
        [
          '状态：待支付',
          `商品：${packageName}`,
          ...(checkout.rewards?.length ? ['套餐奖励：' + checkout.rewards.join('、')] : []),
          ...(checkout.couponLine ? [checkout.couponLine] : []),
          `实付金额：¥${yuan}`,
          '支付方式：现金扫码',
          `订单号：${orderNo}`,
          '说明：请使用下方支付二维码。',
          ...(checkout.promotionTexts ? ['本订单返利参与说明', ...checkout.promotionTexts] : [])
        ],
        [
          { label: '查询订单', command: `/查询充值订单 ${orderNo}`, autoEnter: false },
          { label: '恢复支付二维码', command: `/继续支付 ${orderNo}`, autoEnter: false }
        ]
      )
    );

    if (funding) {
      content.addNewline().addText('请扫码或在外部浏览器打开').addLink('支付链接', checkout.payUrl);
    }
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '订单待支付',

        content,
        footer: funding
          ? [
              { label: '我的钱包', command: '/我的钱包', autoEnter: false },
              { label: '我的订单', command: '/我的订单', autoEnter: false }
            ]
          : navigation
      })
    );
  }
  try {
    await sendPaymentQr(client, checkout);
  } catch {
    await feedback(`订单已创建，但支付二维码未确认送达。订单号：${orderNo}，请从我的订单恢复支付二维码。`);

    return;
  }

  let pollCount = 0;
  const maxPolls = Math.ceil(TIMEOUT_MS / POLL_INTERVAL_MS);
  let processing = false;

  const pollTimer = setInterval(() => {
    pollCount++;

    void (async () => {
      if (processing) {
        return;
      }

      processing = true;
      try {
        const operation = pollCount >= maxPolls ? 'normal.payment-timeout' : 'normal.payment-state';
        const raw = await requestRobotBusiness(e, operation, { orderNo }, parseRobotNormalPaymentState);

        // Stop before a refusal or middleware branch advances the parent res.
        if (!raw.success || raw.branch === 'middleware') {
          clearInterval(pollTimer);
        }
        const response = await finishRobotBusiness(e, raw, parentNext, reply => feedback('支付结果待核对，订单号：' + orderNo + '。' + reply.text), false);

        if (response.handled) {
          return;
        }
        const { order, receipt, timedOut, cancelled } = response.data;

        if (order.status === 'SUCCESS') {
          clearInterval(pollTimer);
          if (gift) {
            await message.send(
              detailBubble({
                isPrivate,
                bid,

                bar: false,
                title: '赠送成功',
                groups: [{ title: packageName, lines: ['状态：已到账'], actions: [query] }],
                footer: navigation
              })
            );

            return;
          }
          if (orderNo.startsWith('GX')) {
            await feedback('已到账 ' + yuan + ' 创世结晶，可在我的权益中查看。');

            return;
          }
          await message.send(
            FormatGui({
              isPrivate,
              bid,
              title: '充值成功',
              content: Format.createMarkdown()
                .addText('状态：支付成功')
                .addNewline()
                .addText('商品：' + packageName)
                .addNewline()
                .addText('实付：¥' + yuan + ' · 现金扫码')
                .addNewline()
                .addText('订单号：' + orderNo)
                .addNewline()
                .addText(checkout.couponLine ?? '')
                .addNewline()
                .addBlockquote(buildRechargeSuccessContent(receipt)),
              footer: [
                { label: '我的资料', command: '/我的资料', autoEnter: false },
                { label: '储物袋', command: '/储物袋', autoEnter: false },
                query,
                ...navigation
              ]
            })
          );

          return;
        }
        if (order.status !== 'PENDING' && order.status !== 'PAID') {
          clearInterval(pollTimer);
          const state =
            order.status === 'TIMEOUT'
              ? '支付入口已失效，关单结果待核对'
              : order.status === 'FAILED'
                ? '支付失败'
                : order.status === 'REFUND'
                  ? '已退款'
                  : '请核对原订单';

          await pending(`状态：${state}。订单状态：${order.status}`);

          return;
        }
        if (timedOut) {
          clearInterval(pollTimer);
          const md = Format.createMarkdown().addText(
            cancelled
              ? '支付等待超时，服务端已关闭待支付订单。如已付款，请保留订单号并查询原订单。'
              : order.status === 'PAID'
                ? '订单已支付，奖励仍在处理中，请查询原订单确认到账。'
                : '自动查询已结束，订单关闭结果尚未确认，请查询原订单。'
          );

          await message.send(
            FormatGui({
              isPrivate,
              bid,
              title: '充值购买',
              content: md.addNewline().addText('订单号：' + orderNo),
              footer: [query, ...navigation]
            })
          );
        }
      } catch (err) {
        logger.error(`[Pay] 轮询支付状态异常: orderNo=${orderNo}`, err);
        if (pollCount >= maxPolls) {
          clearInterval(pollTimer);
          await pending('状态：结果待核对。自动查询已结束，请查看原订单。');
        }
      } finally {
        processing = false;
      }
    })();
  }, POLL_INTERVAL_MS);
}
