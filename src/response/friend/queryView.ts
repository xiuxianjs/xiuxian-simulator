import { PAGE_SIZE } from '@src/constants';
import { appendMiddlewareAdvice, sendMiddlewareReply } from '@src/response/middlewareReply';
import { friendRecoveryTips } from '@src/response/friendRecovery';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';

export const backToFriends = { label: '返回我的好友', command: '/我的好友' };
export const backToSocial = { label: '返回社交', command: '/更多 社交' };
export const friendRequests = { label: '好友申请', command: '/好友申请' };

export function friendQueryPage<T>(value: unknown, page: number, parse: (rows: unknown) => T[]) {
  const legacy = Array.isArray(value);
  const data = value as { total: number; items: unknown };
  const rows = parse(legacy ? value : data.items);
  const count = legacy ? rows.length : data.total;
  const total = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const current = Math.min(page, total);
  const start = (current - 1) * PAGE_SIZE;
  const items = legacy ? rows.slice(start, start + PAGE_SIZE) : rows;

  if (!Number.isSafeInteger(count) || count < 0 || items.length !== Math.min(PAGE_SIZE, count - start)) {
    throw new Error('社交列表分页数据不完整');
  }

  return { items, count, total, current };
}

export function friendQueryFailure(
  event: GameEvent,
  title: string,
  retry: string,
  back: { label: string; command: string },
  operation: 'friends.overview' | 'friends.requests' | 'friends.blocklist'
) {
  const [message] = useMessage(event);
  const failure = async (reason = `${title}加载失败，请稍后再试。`) => {
    const content = Format.createMarkdown().addText(`状态：${reason}`);

    appendMiddlewareAdvice(content, friendRecoveryTips(operation, reason));
    await message.send(
      FormatGui({ isPrivate: isPrivateEvent(event), bid: event.UserId, title, content, footer: [[{ label: '重试', command: retry }], [back]] })
    );
  };
  const render = async (reply: RobotMiddlewareReply) => {
    if (reply.quote || reply.blocks?.length || reply.rawLines || reply.nav || reply.shortages?.length || reply.treasureEffects) {
      await sendMiddlewareReply(
        event,
        { ...reply, title, buttons: [...reply.buttons.filter(button => button.command !== back.command), back] },
        'footer',
        true
      );

      return;
    }
    await failure();
  };

  return {
    failure,
    render: adviceRenderer(render),
    handleError: async (error: unknown) => {
      if (getCommandBusinessErrorMessage(error) === undefined) {
        return false;
      }
      await failure();

      return true;
    }
  };
}
