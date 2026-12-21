import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { buildBubble, type BubbleSection, type BubbleAction } from '@src/response/presentation';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';

export const backToCompanion = { label: '返回我的道侣', command: '/我的道侣' };
export const backToSocial = { label: '返回道友往来', command: '/更多 社交' };
export function companionQueryView(event: GameEvent, tasks: boolean) {
  const [message] = useMessage(event);
  const frame = { title: tasks ? '道侣任务' : '我的道侣', bid: event.UserId, isPrivate: isPrivateEvent(event) };
  const back = tasks ? backToCompanion : backToSocial;
  const refresh = { label: '重试', command: tasks ? '/道侣任务' : '/我的道侣' };
  const send = (sections: BubbleSection[], footer: BubbleAction[][] = [[back]]) => message.send(buildBubble({ ...frame, sections, footer }));
  const failure = () => send([{ lines: [`状态：${frame.title}加载失败。`, '说明：请重试查询。'] }], [[refresh], [back]]);
  const render = async (reply: RobotMiddlewareReply) => {
    if (reply.quote || reply.blocks?.length || reply.rawLines || reply.nav || reply.shortages?.length || reply.treasureEffects) {
      await sendMiddlewareReply(
        event,
        { ...reply, title: frame.title, buttons: [...reply.buttons.filter(button => button.command !== back.command), back] },
        'footer',
        true
      );

      return;
    }
    if (reply.buttons.some(button => button.command === '/结为道侣')) {
      await send(
        [{ lines: ['状态：尚未结为道侣。', reply.text], actions: [...reply.buttons, ...(!tasks ? [{ label: '申请列表', command: '/同意道侣' }] : [])] }],
        [[back]]
      );

      return;
    }
    if (reply.buttons.length || reply.advice.length) {
      await sendMiddlewareReply(
        event,
        { ...reply, title: frame.title, buttons: [...reply.buttons.filter(button => button.command !== back.command), back] },
        'footer',
        true
      );

      return;
    }
    await failure();
  };

  return {
    send,
    frame,
    failure,
    render: adviceRenderer(render),
    handleError: async (error: unknown) => {
      const reason = getCommandBusinessErrorMessage(error);

      if (reason === undefined) {
        return false;
      }
      if (/^需达到.+后开放道侣/.test(reason)) {
        await render({ title: frame.title, heading: '', text: reason, buttons: [{ label: '我的境界', command: '/我的境界' }], advice: [] });
      } else if (/^你当前没有道侣/.test(reason)) {
        await render({ title: frame.title, heading: '', text: reason, buttons: [{ label: '结缘', command: '/结为道侣' }], advice: [] });
      } else {
        await failure();
      }

      return true;
    }
  };
}
