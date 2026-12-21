import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { buildBubble, section, type BubbleAction, type BubbleSection } from '@src/response/presentation';
import { appendMiddlewareAdvice, appendMiddlewareBlocks, sendMiddlewareReply } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import type { RobotBusinessOperation } from '@src/api/bot/robot-business';

export const guildHome = { label: '返回我的宗门', command: '/我的宗门' };
export const guildDirectory = { label: '查看宗门列表', command: '/宗门列表' };
export const ownApplications = { label: '查看我的申请', command: '/我的申请' };
export const reviewApplications = { label: '返回审核列表', command: '/宗门审核' };
export const guildMembers = { label: '查看宗门成员', command: '/宗门成员列表' };

export function guildApplicationView(event: GameEvent, operation: RobotBusinessOperation, title: string, mutation: boolean, recovery: BubbleAction[]) {
  const [message] = useMessage(event);
  const frame = { title, bid: event.UserId, isPrivate: isPrivateEvent(event) };
  const footer = [recovery, [guildHome]];
  const send = (sections: BubbleSection[], actions: BubbleAction[][] = footer) => message.send(buildBubble({ ...frame, sections, footer: actions }));
  const pending = () => send([{ lines: mutation ? ['状态：结果待核对。', '说明：请核对最新申请和宗门状态，再决定下一步。'] : ['状态：申请列表加载失败。', '说明：可重试查询。'] }]);
  const render = async (reply: RobotMiddlewareReply) => {
    const uncertain = /暂时不可用|暂不可用|服务.*未初始化|响应不完整|内部错误|待核对|操作失败，请稍后|申请失败，请稍后/.test(reply.text);
    const noGuild = /尚未加入宗门|未加入任何宗门|没有加入宗门/.test(reply.text);
    const noPermission = /只有长老及以上|权限不足|没有执行该操作的权限/.test(reply.text) || reply.heading === '权限不足';
    const autoRejected = reply.heading.includes('审核失败') && /申请人处于退出宗门冷却期|申请人已加入其他宗门|宗门人数已满/.test(reply.text);
    const duplicate = operation === 'guild.apply' && /已经申请过该宗门/.test(reply.text);
    const status = duplicate
      ? '已提交，待审核'
      : autoRejected
        ? '申请已自动拒绝'
        : noGuild
          ? '尚未加入宗门'
          : noPermission
            ? '无审核权限'
            : uncertain
              ? mutation
                ? '结果待核对'
                : '加载失败'
              : mutation
                ? '操作未完成'
                : '加载失败';
    const md = Format.createMarkdown().addBlockquote(section({ lines: ['状态：' + status + '。', ...(reply.heading ? [reply.heading] : []), reply.text] }));

    if (reply.quote && reply.quote !== reply.text) {
      md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareBlocks(md, reply.blocks);
    appendMiddlewareAdvice(md, reply.advice);
    if (uncertain && mutation) {
      md.addNewline().addText('说明：请核对最新申请和宗门状态，再决定下一步。');
    }
    const actions = [...reply.buttons, ...(noPermission || noGuild ? [] : recovery)].filter(button => button.command !== guildHome.command);

    if (noGuild && !actions.some(button => button.command === guildDirectory.command)) {
      actions.push(guildDirectory);
    }
    await message.send(FormatGui({ ...frame, content: md, footer: [[...new Map(actions.map(button => [button.command, button])).values()], [guildHome]] }));
  };
  const feedback = adviceRenderer(async (reply: RobotMiddlewareReply) => {
    if (reply.rawLines || reply.shortages?.length || reply.nav || reply.treasureEffects) {
      await sendMiddlewareReply(
        event,
        { ...reply, title, buttons: [...reply.buttons.filter(button => button.command !== guildHome.command), guildHome] },
        'footer',
        true
      );

      return;
    }
    await render(reply);
  });

  return {
    frame,
    send,
    pending,
    render: feedback,
    handleError: async (error: unknown) => {
      const reason = getCommandBusinessErrorMessage(error);

      if (reason === undefined) {
        return false;
      }
      await feedback(withBusinessRecovery(operation, { title, heading: '', text: reason, buttons: [], advice: [] }));

      return true;
    }
  };
}
