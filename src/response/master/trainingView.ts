import { Format } from 'alemonjs';
import { FormatGui } from '@src/utils/messageHelper';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import type { GameEvent } from '@src/types/event';
import { useMessage } from '@src/utils/useMessage';

export const footer = [
  { label: '查看今日培养', command: '/我的师门 日常' },
  { label: '返回师门', command: '/我的师门' }
];
export function trainingStatus(text: string) {
  if (/本次共完成 [1-9]/.test(text)) {
    return /失败|不足|已满|无法继续/.test(text) ? '部分完成' : '已结算';
  }
  if (/丹药不足|物品数量不足/.test(text)) {
    return '材料不足';
  }
  if (/暂无在门下/.test(text)) {
    return '暂无可培养徒弟';
  }
  if (/暂时不可用|暂不可用|待核对|内部错误|超时|响应不完整|无法确认|网络异常/.test(text)) {
    return '结果待核对';
  }
  if (/已完成培养|培养收益已关闭/.test(text)) {
    return '培养收益已关闭';
  }
  if (/次数.*(?:上限|已满|用尽)/.test(text)) {
    return '今日次数已达上限';
  }
  if (/不足/.test(text)) {
    return '材料不足';
  }

  return '操作未完成';
}
export function trainingFeedback(event: GameEvent, title: string) {
  const [message] = useMessage(event);

  return adviceRenderer(async (reply: RobotMiddlewareReply) => {
    const status = trainingStatus(reply.text);
    const md = Format.createMarkdown()
      .addBold('状态：' + status)
      .addNewline()
      .addText(reply.text);

    if (reply.heading) {
      md.addNewline().addBold(reply.heading);
    }
    if (reply.quote && reply.quote !== reply.text) {
      md.addNewline().addText(reply.quote);
    }
    appendMiddlewareBlocks(md, reply.blocks);
    appendMiddlewareAdvice(md, reply.advice);
    if (status === '结果待核对') {
      md.addNewline().addText('请核对今日次数、背包和原回执，避免重复操作。');
    }
    await message.send(
      FormatGui({
        title,
        bid: event.UserId,
        isPrivate: event.isPrivate ?? false,
        content: md,
        footer: [reply.buttons.filter(b => !footer.some(item => item.command === b.command)), footer]
      })
    );
  });
}
