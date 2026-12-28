import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';
/**
 * 充值购买
 * 指令：/充值购买 <套餐ID>
 */
import { BackendAPIError } from '@src/api/bot/client';
import { CheckoutPromotionDecodeError } from '@src/api/bot/sponsor-payment';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { NormalPackageListDecodeError, parseRobotNormalPaymentCreate } from '@src/api/bot/normal-payment';
import { selects } from '@src/response/config';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

import { genesisBubble, parseGenesis } from '../genesis';
import { presentPaymentCheckout } from '../checkoutFlow';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = isPrivateEvent(e);

  if (!isPrivate) {
    await message.send(FormatGui({ isPrivate, bid, title: '充值与优惠', content: Format.createMarkdown().addText('请在机器人私聊中查看优惠券或购买套餐。') }));

    return;
  }

  const [, parentNext] = useEvent();
  const navigation = [
    { label: '我的订单', command: '/我的订单', autoEnter: false },
    { label: '返回充值', command: '/充值', autoEnter: false }
  ];
  const feedback = async (text: string) => {
    const expired = /订单已失效|已过期|超过支付有效期|确认编号已失效/.test(text);
    const unknown = /待核对|暂未确认|未确认送达|异常|创建订单失败|查询失败/.test(text);
    const state = expired ? '已失效' : unknown ? '结果待核对' : '请查看以下说明';

    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '充值购买',
        content: Format.createMarkdown()
          .addText('状态：' + state)
          .addNewline()
          .addText(text),
        footer: navigation
      })
    );
  };

  try {
    let created: ReturnType<typeof parseRobotNormalPaymentCreate> | NonNullable<ReturnType<typeof parseGenesis>>;

    try {
      const response = await runRobotBusiness(
        e,
        'normal.payment-create',
        { input: e.MessageText ?? '', private: isPrivate },
        value => parseGenesis(value) ?? parseRobotNormalPaymentCreate(value),
        parentNext,
        reply => feedback(reply.text)
      );

      if (response.handled) {
        return;
      }
      created = response.data;
    } catch (error) {
      if (error instanceof CheckoutPromotionDecodeError) {
        await message.send(
          FormatGui({
            isPrivate,
            bid,
            title: '原订单待核对',
            content: Format.createMarkdown().addBlockquote(
              createQuoteMarkdown(
                [error.message],
                [
                  { label: '查询原订单', command: `/查询充值订单 ${error.orderNo}`, autoEnter: false },
                  { label: '恢复原订单', command: `/继续支付 ${error.orderNo}`, autoEnter: false }
                ]
              )
            ),
            footer: navigation
          })
        );

        return;
      }
      await feedback(
        error instanceof NormalPackageListDecodeError
          ? '⚠️ 充值购买异常，请稍后重试'
          : error instanceof BackendAPIError && error.status !== undefined && error.status >= 400 && error.status < 500
            ? error.message
            : '支付结果暂未确认，请先查看我的订单，避免重复提交。'
      );

      return;
    }
    if (created.kind === 'genesis') {
      const coupons = (e.MessageText ?? '').match(/^[\s/#＃!！]*我的优惠券(?:\s+(记录))?\s*$/);

      await message.send(genesisBubble(bid, created, !!coupons, !!coupons?.[1]));

      return;
    }
    if (created.kind === 'packages') {
      const result = created;
      const md = Format.createMarkdown();

      if (result.packages.length) {
        md.addText('状态：选择套餐后查看支付方式').addNewline();
      }

      for (const pkg of result.packages) {
        const quote = createQuoteMarkdown(
          [`${pkg.name} · ¥${pkg.yuan}${pkg.doubleAvailable ? ' · 首充双倍' : ''}`],
          [{ label: '查看支付', command: `/充值购买 ${pkg.id}`, autoEnter: false }]
        );

        if (pkg.grantSpiritMilk > 0) {
          quote.addNewline().addText(`道晶 ${pkg.grantSpiritMilk}`);
        }
        md.addBlockquote(quote);
      }
      if (!result.packages.length) {
        md.addText('状态：暂无套餐上架');
      }
      await message.send(
        FormatGui({
          isPrivate,
          bid,
          title: '充值',
          content: md,
          footer: [{ label: '返回权益', command: '/我的权益', autoEnter: false }, ...navigation]
        })
      );

      return;
    }
    await presentPaymentCheckout(e, created.checkout, parentNext, feedback);
  } catch (err) {
    logger.error('[Pay] 充值购买异常', err);
    await feedback('支付结果暂未确认，请先查看我的订单，避免重复提交。');
  }
});
