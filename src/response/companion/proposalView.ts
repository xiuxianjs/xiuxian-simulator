import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { buildBubble, type BubbleSection, type BubbleAction } from '@src/response/presentation';
import { appendMiddlewareAdvice, sendMiddlewareReply } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { cleanLegacyInputFeedback } from '@src/response/legacyInputFeedback';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';
import { backToCompanion } from './queryView';

export const proposalInbox = { label: '查看申请', command: '/同意道侣' };
export const proposalCandidates = { label: '查看结缘候选', command: '/结为道侣' };
export function proposalView(event: GameEvent, operation: 'companion.propose' | 'companion.accept' | 'companion.reject', title: string) {
  const [message] = useMessage(event);
  const frame = { title, bid: event.UserId, isPrivate: isPrivateEvent(event) };
  const recovery = operation === 'companion.propose' ? proposalCandidates : proposalInbox;
  const footer = [[recovery], [backToCompanion]];
  const send = (sections: BubbleSection[], actions: BubbleAction[][] = footer) => message.send(buildBubble({ ...frame, sections, footer: actions }));
  const pending = (query = false) => send([{ lines: [query ? '状态：加载失败。' : '状态：结果待核对。', '说明：请查看当前道侣关系及申请记录，核对后再决定下一步。'] }]);
  const render = async (raw: RobotMiddlewareReply) => {
    const reply = cleanLegacyInputFeedback(operation, raw);

    if (reply.blocks?.length || reply.rawLines || reply.nav || reply.shortages?.length || reply.treasureEffects) {
      await sendMiddlewareReply(
        event,
        { ...reply, title, buttons: [...reply.buttons.filter(b => !footer.flat().some(a => a.command === b.command)), ...footer.flat()] },
        'footer',
        true
      );

      return;
    }
    const uncertain = /发起道侣申请失败|响应不完整|服务未初始化|服务暂不可用|内部错误|record not found/.test(reply.text);
    const content = Format.createMarkdown()
      .addText(uncertain ? '状态：结果待核对。' : '状态：操作未完成。')
      .addNewline()
      .addText(reply.text);

    if (reply.heading) {
      content.addNewline().addBold(reply.heading);
    }
    if (reply.quote) {
      content.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareAdvice(content, reply.advice);
    const actions = reply.buttons.filter(b => !footer.flat().some(a => a.command === b.command));

    if (/没有誓约道具|没有可用的誓约道具/.test(reply.text)) {
      actions.push({ label: '查看商店', command: '/商店' });
    }
    if (/双方必须先是好友|灵契值不足/.test(reply.text)) {
      actions.push({ label: '我的好友', command: '/我的好友' });
    }
    await message.send(FormatGui({ ...frame, content, footer: [[...actions, recovery], [backToCompanion]] }));
  };

  return {
    frame,
    send,
    pending,
    render: adviceRenderer(render),
    handleError: async (error: unknown) => {
      const text = getCommandBusinessErrorMessage(error);

      if (text === undefined) {
        return false;
      }
      await render({ title, heading: '', text, buttons: [], advice: [] });

      return true;
    }
  };
}
