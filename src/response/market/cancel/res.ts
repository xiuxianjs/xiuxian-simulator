import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { marketRecoveryTips } from '@src/response/marketRecovery';
import { buildBubble } from '@src/response/presentation';
const listings = { label: '我的上架', command: '/我的上架' };
const saleBack = { label: '返回珍宝楼', command: '/珍宝楼' };

const referencePattern = /^r1_[a-z0-9]{1,13}_mc_[a-z0-9]{1,13}_[a-f0-9]{24}$/;
const records = { label: '查看交易记录', command: '/我的交易记录' };

function status(text: string) {
  if (/待核对|暂时不可用|暂不可用|超时|内部错误/.test(text)) {
    return '结果待核对';
  }
  if (/锁定中|公示/.test(text)) {
    return '锁定中';
  }
  if (/已下架或已售罄/.test(text)) {
    return '挂单已结束';
  }
  if (/已售罄/.test(text)) {
    return '已售罄';
  }
  if (/已下架/.test(text)) {
    return '已下架';
  }
  if (/失效|已变化|确认编号无效/.test(text)) {
    return '确认已失效';
  }

  return '下架未完成';
}

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const frame = { isPrivate: e.isPrivate ?? false, bid: e.UserId, title: '交易下架' };
  const text = (e.MessageText ?? '').trim();
  const confirm = /交易下架\s+确认(?:\s+(.*))?$/.exec(text);
  const reference = confirm?.[1] ?? '';
  const id = /交易下架\s+(\d+)$/.exec(text);
  const sendFailure = async (reason: string, advice: Parameters<typeof appendMiddlewareAdvice>[1] = marketRecoveryTips('market.cancel', reason)) => {
    const content = Format.createMarkdown()
      .addText('状态：' + status(reason))
      .addNewline()
      .addText(reason);

    for (const tip of advice ?? []) {
      if ([listings, records, saleBack].some(button => button.command === tip.command)) {
        content.addNewline().addText(tip.description);
      } else {
        appendMiddlewareAdvice(content, [tip]);
      }
    }
    await message.send(FormatGui({ ...frame, content, footer: [listings, records, saleBack] }));
  };

  if (confirm && !referencePattern.test(reference)) {
    await sendFailure('确认编号无效，请重新打开我的上架。');

    return;
  }
  const args = confirm ? { reference } : { listingId: id ? Number(id[1]) : null, referencePreview: true };

  try {
    const result = await runRobotBusiness(
      e,
      'market.cancel',
      args,
      data => data as {
          reference: string;
          preview: {
            listingId: number;
            name: string;
            quantity: number;
            unitPrice: number;
            currency: string;
            fee: number;
            refund: number;
            category: string;
            petExpired?: boolean;
          };
          receipt: { listingId: number; itemName: string; quantity: number; feeAmount?: number; message: string; spiritPetId?: number };
        },
      next,
      adviceRenderer(reply => sendFailure(reply.text, reply.advice?.length ? reply.advice : undefined)),
      undefined,
      async error => {
        const reason = getCommandBusinessErrorMessage(error);

        if (!reason) {
          return false;
        }
        await sendFailure(reason);

        return true;
      }
    );

    if (result.handled) {
      return;
    }
    if (confirm) {
      const r = result.data.receipt;

      if (
        !r?.itemName ||
        !r.message ||
        ![r.listingId, r.quantity, r.feeAmount ?? 0].every(Number.isSafeInteger) ||
        r.listingId < 1 ||
        r.quantity < 1 ||
        (r.feeAmount ?? 0) < 0
      ) {
        throw new Error('下架回执不完整');
      }
      const pet = r.spiritPetId;
      const returned = r.message === '下架成功' ? '已返还剩余物品 ×' + r.quantity : r.message;

      await message.send(
        buildBubble({
          ...frame,
          sections: [{ lines: ['状态：下架成功', r.itemName + ' · 上架 #' + r.listingId, returned, '手续费已返还：' + (r.feeAmount ?? 0) + ' 灵晶'] }],
          footer: [
            ...(pet
              ? [
                  { label: '查看灵宠', command: '/灵宠详情 ' + pet },
                  { label: '我的灵宠', command: '/我的灵宠' }
                ]
              : []),
            listings,
            records,
            saleBack
          ]
        })
      );

      return;
    }
    const q = result.data.preview;
    const ref = result.data.reference;

    const validNumbers = q && [q.listingId, q.quantity, q.unitPrice, q.fee, q.refund].every(Number.isSafeInteger);

    if (
      !q?.name ||
      !q.currency ||
      !q.category ||
      !referencePattern.test(ref) ||
      !validNumbers ||
      q.listingId !== args.listingId ||
      q.quantity < 1 ||
      q.refund < 0 ||
      q.refund > q.fee
    ) {
      throw new Error('下架预览不完整');
    }
    const returned = q.petExpired
      ? '灵宠已寿尽，将记入灵宠历史'
      : q.category === 'spirit_pet'
        ? '灵宠退回我的灵宠'
        : q.category === 'fish'
          ? '原鱼退回储物袋'
          : '剩余物品退回储物袋';

    await message.send(
      buildBubble({
        ...frame,
        sections: [
          {
            title: '目标',
            lines: ['状态：可下架 · 确认有效期60秒', q.name + ' · 上架 #' + q.listingId, '剩余数量：' + q.quantity, '单价：' + q.unitPrice + ' ' + q.currency]
          },
          {
            title: '确认',
            lines: [
              returned,
              '原手续费：' + q.fee + ' 灵晶',
              '返还手续费：' + q.refund + ' 灵晶',
              '已成交部分的手续费不退',
              '超过每日免费撤单次数可能扣3点信誉分'
            ],
            actions: [{ label: '确认下架', command: '/交易下架 确认 ' + ref, autoEnter: false }]
          }
        ],
        footer: [records, { label: '取消并返回我的上架', command: listings.command }]
      })
    );
  } catch {
    await sendFailure(confirm ? '下架结果待核对，请查看我的上架和交易记录，避免重复提交。' : '下架预览加载失败，请从我的上架重新查看。');
  }
});
