import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { buildBubble, section, type BubbleAction, type BubbleSection } from '@src/response/presentation';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { cleanLegacyInputFeedback } from '@src/response/legacyInputFeedback';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import type { RobotBusinessOperation } from '@src/api/bot/robot-business';

export const backToGuild = { label: '返回我的宗门', command: '/我的宗门' };
export const guildMembers = { label: '查看宗门成员', command: '/宗门成员列表' };
export const roleOptions = { label: '查看可任命职位', command: '/宗门改职' };
export const resignOptions = { label: '查看卸任对象', command: '/卸任' };
export const kickOptions = { label: '查看可踢出成员', command: '/踢出成员' };

export function guildMemberView(event: GameEvent, operation: RobotBusinessOperation, title: string, mutation: boolean, actions: BubbleAction[]) {
  const [message] = useMessage(event);
  const frame = { title, isPrivate: isPrivateEvent(event), bid: event.UserId };
  const send = (sections: BubbleSection[], footer: BubbleAction[][] = [actions, [backToGuild]]) => message.send(buildBubble({ ...frame, sections, footer }));
  const pending = () => send([{ lines: mutation ? ['状态：结果待核对。', '说明：请核对当前成员及职位后再决定下一步。'] : ['状态：列表加载失败。', '说明：可重试查询。'] }]);
  const render = adviceRenderer(async (reply: RobotMiddlewareReply) => {
    const noGuild = /未加入.*宗门|不在宗门中|没有宗门/.test(reply.text);
    const unknown = /暂时不可用|暂不可用|响应不完整|服务.*(?:未初始化|未配置)|内部错误|待核对|操作失败，请稍后/.test(reply.text);
    const permission = /权限不足|没有执行该操作的权限|只能任命比自己|不能任命.*职位|只有宗主/.test(reply.text);
    const status = noGuild
      ? '尚未加入宗门'
      : permission
        ? '操作受限'
        : unknown && mutation
          ? '结果待核对'
          : unknown || !mutation
            ? '列表加载失败'
            : '操作未完成';
    const md = Format.createMarkdown().addBlockquote(section({ lines: ['状态：' + status + '。', reply.text] }));

    if (reply.heading) {
      md.addNewline().addBold(reply.heading);
    }
    if (reply.quote && reply.quote !== reply.text) {
      md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareBlocks(md, reply.blocks);
    appendMiddlewareAdvice(md, reply.advice);
    if (unknown && mutation) {
      md.addNewline().addText('说明：请核对当前宗门状态和原回执，再决定下一步。');
    }
    const recovery = [...reply.buttons, ...(noGuild ? [{ label: '查看宗门列表', command: '/宗门列表' }] : permission ? [] : actions)].filter(
      button => button.command !== backToGuild.command
    );

    if (/未回收的宗门红包/.test(reply.text)) {
      recovery.push({ label: '查看发出的红包', command: '/我发的红包' });
    }
    await message.send(FormatGui({ ...frame, content: md, footer: [[...new Map(recovery.map(button => [button.command, button])).values()], [backToGuild]] }));
  });

  return {
    frame,
    send,
    pending,
    render,
    handleError: async (error: unknown) => {
      const reason = getCommandBusinessErrorMessage(error);

      if (reason === undefined) {
        return false;
      }
      await render(withBusinessRecovery(operation, cleanLegacyInputFeedback(operation, { title, heading: '', text: reason, buttons: [], advice: [] })));

      return true;
    }
  };
}
