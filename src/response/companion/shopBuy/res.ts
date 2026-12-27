import { isShopPurchaseReference, parseShopPurchaseReferenceResult } from '@src/api/bot/interaction-overview';
import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { displayCurrencyText } from '@src/constants/currency';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotCompanionShopPurchase } from '@src/api/bot/companion-shop-robot';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { buildBubble, section } from '@src/response/presentation';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { backToCompanion } from '../queryView';

const shop = { label: '返回道侣商店', command: '/商店 道侣' };
const bag = { label: '查看储物袋', command: '/储物袋' };

/** 兼容旧兑换指令，仍由服务端验证购买资格、报价和结算。 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const frame = { isPrivate: isPrivateEvent(e), bid: e.UserId, title: '道侣商店 · 兑换' };
  const text = e.MessageText?.trim() ?? '';
  const match = text.match(/道侣商店兑换\s+(\d+)(?:\s+(\d+))?(\s+确认)?$/);
  const productId = match ? Number(match[1]) : null;
  const count = match ? (match[2] ? Number(match[2]) : 1) : null;
  const original = /^[!！/#＃]?道侣商店兑换\s+确认\s+(\S+)$/.exec(text)?.[1];
  const confirmed = Boolean(original);
  const back = [shop, backToCompanion];
  const pending = () => message.send(
      buildBubble({
        ...frame,
        sections: [
          {
            lines: confirmed
              ? ['状态：结果待核对。', '说明：请核对同心值及储物袋，确认后再决定是否兑换。']
              : ['状态：兑换预览加载失败。', '说明：可返回商店重新选择商品。']
          }
        ],
        footer: confirmed ? [[bag], back] : [back]
      })
    );
  const renderFeedback = async (reply: RobotMiddlewareReply) => {
    const usage = reply.text.startsWith('使用方法：');
    const unknown = /暂时不可用|服务.*未初始化|响应不完整|待核对|内部错误|兑换失败，请稍后/.test(reply.text);
    const status = usage ? '选择兑换商品' : unknown ? (confirmed ? '结果待核对' : '兑换预览加载失败') : '兑换未完成';
    const md = Format.createMarkdown().addBlockquote(section({ lines: ['状态：' + status + '。', ...reply.text.split('\n')] }));

    if (reply.quote) {
      md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareBlocks(md, reply.blocks);
    appendMiddlewareAdvice(md, reply.advice);
    const actions = reply.buttons.filter(button => !back.some(action => action.command === button.command));

    if (/需达到.+后开放|境界/.test(reply.text)) {
      actions.push({ label: '查看境界', command: '/我的境界' });
    }
    if (/同心值不足/.test(reply.text)) {
      actions.push({ label: '查看道侣任务', command: '/道侣任务' });
    }
    if (status === '结果待核对') {
      md.addNewline().addText('说明：请核对同心值及储物袋，确认后再决定是否兑换。');
      actions.push(bag);
    }
    await message.send(FormatGui({ ...frame, content: md, footer: [[...new Map(actions.map(button => [button.command, button])).values()], back] }));
  };

  try {
    if (original && (!isShopPurchaseReference(original) || [...text].length > 80)) {
      await renderFeedback({ title: frame.title, heading: '', text: '确认编号无效，请重新选择商品。', buttons: [], advice: [] });

      return;
    }
    const response = await runRobotBusiness(
      e,
      original ? 'shops.purchase' : 'companion.shop-purchase',
      original ? { mode: 'reference', reference: original } : { mode: match ? 'quote' : 'usage', productId, count, confirmed: false },
      value => original
          ? parseRobotCompanionShopPurchase({ ...parseShopPurchaseReferenceResult(value, original), mode: 'result' })
          : parseRobotCompanionShopPurchase(value),
      next,
      adviceRenderer(renderFeedback),
      undefined,
      async error => {
        const reason = getCommandBusinessErrorMessage(error);

        if (reason === undefined) {
          return false;
        }
        await renderFeedback({ title: frame.title, heading: '', text: reason, buttons: [], advice: [] });

        return true;
      }
    );

    if (response.handled) {
      return;
    }
    const result = response.data;

    if (result.mode === 'preview') {
      await pending();

      return;
    }
    if (result.mode === 'quote') {
      if (!match || result.productId !== productId || result.count !== count) {
        await pending();

        return;
      }
      const confirmCmd = '/道侣商店兑换 确认 ' + result.reference;

      await message.send(
        buildBubble({
          ...frame,
          title: '道侣商店 · 确认兑换',
          sections: [
            {
              title: result.name,
              id: result.productId,
              lines: [
                '状态：待确认兑换。',
                '兑换份数：' + result.count,
                '合计：' + displayCurrencyText(result.paid),
                '获得：' + result.name + ' ×' + result.grantQuantity,
                '时限：5 分钟内有效。报价变化需重新预览，取消不扣同心值。'
              ]
            }
          ],
          footer: [[{ label: '确认兑换', command: confirmCmd }], [{ ...shop, label: '取消并返回商店' }, backToCompanion]]
        })
      );

      return;
    }
    if (!confirmed) {
      await pending();

      return;
    }
    await message.send(
      buildBubble({
        ...frame,
        sections: [
          {
            title: result.name,
            lines: [
              '状态：兑换成功。',
              '兑换份数：' + result.buyCount,
              '消耗：' + displayCurrencyText(result.paid),
              '获得：' + result.name + ' ×' + result.granted
            ]
          }
        ],
        footer: [[bag], back]
      })
    );
  } catch {
    await pending();
  }
});
