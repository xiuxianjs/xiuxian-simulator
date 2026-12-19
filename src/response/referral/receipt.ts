import { appendMiddlewareAdvice, sendMiddlewareReply } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { referralRecoveryTips } from '@src/response/referralRecovery';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { FormatGui } from '@src/utils/messageHelper';
import { useMessage } from '@src/utils/useMessage';
import { Format } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';

export const backToReferral = { label: '返回邀请码', command: '/邀请码' };
export const viewInvitees = { label: '查看我的邀请', command: '/我的邀请' };

export function referralRefusal(
  e: GameEvent,
  operation: 'referral.bind' | 'referral.claim' | 'referral.rules-count' | 'referral.rules-realm' | 'referral.rules-vip',
  title: string,
  status: (reason: string) => string
) {
  const [message] = useMessage(e);
  const render = async (reply: RobotMiddlewareReply) => {
    // Preserve structured replies, including their original navigation.
    if (reply.rawLines || reply.nav || reply.treasureEffects || reply.shortages?.length || reply.blocks?.length) {
      await sendMiddlewareReply(
        e,
        { ...reply, title, buttons: [...reply.buttons, ...(!reply.buttons.some(button => button.command === backToReferral.command) ? [backToReferral] : [])] },
        'footer',
        true
      );

      return;
    }
    const content = Format.createMarkdown()
      .addText(`状态：${status(reply.text)}`)
      .addNewline();

    if (reply.heading) { content.addBold(reply.heading).addNewline(); }
    content.addText(reply.text);
    if (reply.quote) { content.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote)); }
    appendMiddlewareAdvice(content, reply.advice);
    await message.send(
      FormatGui({
        isPrivate: isPrivateEvent(e),
        bid: e.UserId,
        title,
        content,
        footer: [reply.buttons.filter(button => button.command !== backToReferral.command), [backToReferral]]
      })
    );
  };

  return {
    render: adviceRenderer(render),
    handleError: async (error: unknown) => {
      const reason = getCommandBusinessErrorMessage(error);

      if (reason === undefined) { return false; }
      await render(withBusinessRecovery(operation, { title, heading: '', text: reason, buttons: [], advice: [] }));

      return true;
    },
    fallback: (text: string) => render({
        title,
        heading: '',
        text,
        buttons: [],
        advice: referralRecoveryTips(operation, text).map(tip => ({ command: tip.command, description: tip.description }))
      })
  };
}
