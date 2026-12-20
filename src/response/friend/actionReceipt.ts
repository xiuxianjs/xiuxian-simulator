import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { buildBubble } from '@src/response/presentation';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';
import { appendMiddlewareAdvice, sendMiddlewareReply } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { friendRecoveryTips } from '@src/response/friendRecovery';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { backToFriends, friendRequests } from './queryView';

type FriendOperation = 'friends.request' | 'friends.accept' | 'friends.reject';

const knownReasons = new Map([
  ['不能添加自己为好友', '申请未发送'],
  ['该用户不存在', '申请未完成'],
  ['对方已关闭好友申请', '对方关闭了好友申请'],
  ['你们已经是好友了', '已经是好友'],
  ['你已拉黑对方，请先取消拉黑', '申请未发送'],
  ['无法向该用户发送结交申请', '申请未发送'],
  ['好友数量已达上限（30人）', '好友数量已达上限'],
  ['对方暂时无法添加好友', '申请未发送'],
  ['对方待处理申请过多，请稍后再试', '申请未发送'],
  ['已发送过结交申请，请等待对方处理', '等待对方处理'],
  ['对方好友数量已达上限', '申请未获同意'],
  ['申请不存在', '申请不可处理'],
  ['好友申请已过期', '申请已过期'],
  ['该申请已处理或已过期', '申请已处理或已过期'],
  ['申请 ID 超出可查询范围', '申请编号无效']
]);

export function friendActionReceipt(event: GameEvent, operation: FriendOperation, title: string) {
  const [message] = useMessage(event);
  const frame = { title, isPrivate: isPrivateEvent(event), bid: event.UserId };
  const decision = operation !== 'friends.request';
  const footer = decision ? [[friendRequests], [backToFriends]] : [[backToFriends]];
  const render = async (reply: RobotMiddlewareReply) => {
    if (reply.quote || reply.blocks?.length || reply.rawLines || reply.nav || reply.shortages?.length || reply.treasureEffects) {
      await sendMiddlewareReply(
        event,
        {
          ...reply,
          title,
          buttons: [...reply.buttons.filter(button => button.command !== backToFriends.command), backToFriends]
        },
        'footer',
        true
      );

      return;
    }
    const [reason] = reply.text.split('\n');
    const status = knownReasons.get(reason) ?? '结果待核对';
    const safeText = knownReasons.has(reason) || reason === '操作失败，请稍后再试' ? reply.text : '暂未获得完整操作回执。';
    const advice = friendRecoveryTips(operation, knownReasons.has(reason) ? reason : '操作失败，请稍后再试');
    const content = Format.createMarkdown().addText(`状态：${status}。`).addNewline().addText(safeText);
    const serverAdvice = reply.advice.filter(tip => !advice.some(local => local.command === tip.command));

    for (const tip of [...advice, ...serverAdvice]) {
      if (footer.flat().some(action => action.command === tip.command)) {
        content.addNewline().addBlockquote(Format.createMarkdown().addText(tip.description));
      } else {
        appendMiddlewareAdvice(content, [tip]);
      }
    }
    if (status === '结果待核对' && !advice.length) {
      content.addNewline().addText('说明：请查看当前好友关系，核对后再决定是否操作。');
    }
    const actions = reply.buttons.filter(button => !footer.flat().some(action => action.command === button.command));

    await message.send(FormatGui({ ...frame, content, footer: [[...actions, ...(decision ? [friendRequests] : [])], [backToFriends]] }));
  };

  return {
    frame,
    footer,
    render: adviceRenderer(render),
    handleError: async (error: unknown) => {
      const reason = getCommandBusinessErrorMessage(error);

      if (reason === undefined) { return false; }
      await render(withBusinessRecovery(operation, { title, heading: '', text: reason, buttons: [], advice: [] }));

      return true;
    },
    pending: () => render({ title, heading: '', text: '操作失败，请稍后再试', buttons: [], advice: [] }),
    usage: () => message.send(
        buildBubble({
          ...frame,
          sections: [
            {
              lines: ['状态：请选择有效申请。', `使用方法：${title} <申请ID>`, '说明：从本人收到的待处理申请选择申请编号，玩家UID不能代替申请ID。'],
              actions: [friendRequests]
            }
          ],
          footer: [[backToFriends]]
        })
      )
  };
}
