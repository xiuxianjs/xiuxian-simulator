import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { buildBubble, type BubbleSection, type BubbleAction } from '@src/response/presentation';
import { appendMiddlewareAdvice, sendMiddlewareReply } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { teamMatchRecoveryTips } from '@src/response/teamMatchRecovery';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import type { TeamMatchSnapshot } from '@src/api/schemas/team-match-snapshot';

export const matchStatus = { label: '查看匹配状态', command: '/匹配状态' };
export const matchCancel = { label: '取消匹配', command: '/取消匹配' };
export const backToTeam = { label: '返回我的队伍', command: '/我的队伍' };
export const matchNotices = { label: '查看通知', command: '/我的通知' };
const strategies: Record<TeamMatchSnapshot['phase'], string> = {
  WAITING: '等待同目标修士进入匹配池',
  SAME_REALM: '仅匹配同大境界修士',
  ADJACENT_REALM: '优先同大境界，其次相邻大境界',
  NEAREST_REALM: '放宽到同目标副本的最近大境界修士'
};

type Operation = 'team-match.start-mainline' | 'team-match.start-dungeon' | 'team-match.snapshot' | 'team-match.cancel';
export const matchStrategy = (phase: TeamMatchSnapshot['phase']) => strategies[phase];
export const matchActiveFooter = [[matchNotices], [backToTeam]];
export function matchView(event: GameEvent, operation: Operation) {
  const [message] = useMessage(event);
  const title =
    operation === 'team-match.cancel'
      ? '取消匹配'
      : operation === 'team-match.snapshot'
        ? '匹配状态'
        : operation === 'team-match.start-mainline'
          ? '主线匹配'
          : '秘境匹配';
  const frame = { title, bid: event.UserId, isPrivate: isPrivateEvent(event) };
  const footer = [[matchNotices, matchStatus], [backToTeam]];
  const send = (sections: BubbleSection[], actions = footer) => message.send(buildBubble({ ...frame, sections, footer: actions }));
  const failure = () => send([
      {
        lines: [operation === 'team-match.snapshot' ? '状态：匹配状态加载失败。' : '状态：结果待核对。', '说明：暂未获得完整回执，请查看当前匹配、队伍和通知。']
      }
    ]);
  const reason = async (text: string, status: string, advice: RobotMiddlewareReply['advice'] = [], buttons: BubbleAction[] = []) => {
    const tips = teamMatchRecoveryTips(operation, text.split('\n')[0]);
    const content = Format.createMarkdown().addText(`状态：${status}。`).addNewline().addText(text);

    for (const tip of [...tips, ...advice.filter(tip => !tips.some(local => local.command === tip.command))]) {
      if (footer.flat().some(action => action.command === tip.command)) {
        content.addNewline().addBlockquote(Format.createMarkdown().addText(tip.description));
      } else {
        appendMiddlewareAdvice(content, [tip]);
      }
    }
    await message.send(
      FormatGui({
        ...frame,
        content,
        footer: [[...buttons.filter(button => !footer.flat().some(action => action.command === button.command)), ...footer[0]], footer[1]]
      })
    );
  };
  const render = async (reply: RobotMiddlewareReply) => {
    if (reply.quote || reply.blocks?.length || reply.rawLines || reply.nav || reply.shortages?.length || reply.treasureEffects) {
      await sendMiddlewareReply(
        event,
        { ...reply, title, buttons: [...reply.buttons.filter(button => !footer.flat().some(action => action.command === button.command)), ...footer.flat()] },
        'footer',
        true
      );

      return;
    }
    const first = reply.text.split('\n')[0];
    const unavailable = ['队伍匹配服务尚未配置', '匹配 Redis 未配置', '匹配Redis未配置', '匹配记录读取失败'].includes(first);

    if (unavailable) {
      await reason(reply.text, operation === 'team-match.snapshot' ? '匹配状态加载失败' : '结果待核对', reply.advice, reply.buttons);

      return;
    }
    const known =
      teamMatchRecoveryTips(operation, first).length ||
      reply.advice.length ||
      reply.buttons.length ||
      /^境界不足/.test(first) ||
      ['秘境不存在', '玩家不存在', '匹配模式仅支持 mainline 或 dungeon', '匹配状态需要核对'].includes(first);

    if (!known) {
      await failure();

      return;
    }
    const status = /已在匹配中/.test(first) ? '已有匹配记录' : /匹配记录格式无效|匹配状态需要核对/.test(first) ? '结果待核对' : '操作未完成';

    await reason(reply.text, status, reply.advice, reply.buttons);
  };

  return {
    send,
    failure,
    reason,
    render: adviceRenderer(render),
    handleError: async (error: unknown) => {
      const text = getCommandBusinessErrorMessage(error);

      if (text === undefined) {
        return false;
      }
      await render(withBusinessRecovery(operation, { title, heading: '', text, buttons: [], advice: [] }));

      return true;
    }
  };
}
