import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { formatGameTime } from '@src/utils/gameTime';
import { buildBubble, type BubbleAction, type BubbleSection } from '@src/response/presentation';
import { appendMiddlewareAdvice, sendMiddlewareReply } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { teamRecoveryTips } from '@src/response/teamRecovery';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { backToTeam, backToTeamList, myApplications, myInvitations } from './queryView';

const reviewApplications = { label: '查看申请', command: '/队伍申请' };
const receiptActions = {
  'teams.create': [],
  'teams.leadership': [],
  'teams.kick': [],
  'teams.position': [],
  'teams.realm': [],
  'teams.leave': [backToTeamList],
  'teams.disband': [backToTeamList],
  'teams.application-approve': [reviewApplications],
  'teams.application-reject': [reviewApplications],
  'teams.application-cancel': [myApplications, backToTeamList],
  'teams.apply': [myApplications, backToTeamList],
  'teams.invitation-accept': [myInvitations],
  'teams.invitation-reject': [myInvitations],
  'teams.invitation-cancel': [],
  'teams.invite': []
};

type ReceiptOperation = keyof typeof receiptActions;
type QueryOperation = 'teams.applications' | 'teams.my-applications' | 'teams.invitations';

export function teamWorkflowView(event: GameEvent, operation: ReceiptOperation | QueryOperation, title: string, retry?: string) {
  const [message] = useMessage(event);
  const frame = { title, isPrivate: isPrivateEvent(event), bid: event.UserId };
  const list = retry !== undefined;
  const lifecycle = operation === 'teams.create' || operation === 'teams.leave' || operation === 'teams.disband';
  const memberManagement = ['teams.leadership', 'teams.kick', 'teams.position', 'teams.realm'].includes(operation);
  const secondary: BubbleAction[] = retry ? [{ label: '重试', command: retry }] : (receiptActions[operation as ReceiptOperation] ?? []);
  const footer = [secondary, [backToTeam]];
  const send = (sections: BubbleSection[], actions = footer) => message.send(buildBubble({ ...frame, sections, footer: actions }));
  const failure = () => send([
      {
        lines: list
          ? [`状态：${title}加载失败。`, '说明：请重试查询。']
          : [
              '状态：结果待核对。',
              '说明：暂未获得完整操作回执，请核对当前队伍及相关记录。',
              ...(lifecycle || memberManagement ? ['说明：核对后再决定是否操作。'] : []),
              ...(['teams.invite', 'teams.invitation-cancel'].includes(operation) ? ['说明：结合原邀请回执和当前成员核对；我的邀请仅包含收到的邀请。'] : [])
            ]
      }
    ]);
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
    const [reason] = reply.text.split('\n');

    if ((lifecycle || memberManagement) && ['队伍服务未启用', '队伍服务未配置'].includes(reason)) {
      await send([{ lines: ['状态：服务暂不可用。', reply.text, '说明：请稍后查看我的队伍。'] }]);

      return;
    }
    if (operation === 'teams.leave' && reason === 'record not found') {
      await send([{ lines: ['状态：离开未完成。', '原因：本次未找到可离开的成员记录。', '说明：请查看我的队伍核对当前状态。'] }]);

      return;
    }
    const tips = teamRecoveryTips(operation, reason);
    const resolved =
      tips.length > 0 ||
      reply.advice.length > 0 ||
      ['不能查看其他队伍的申请', '玩家不存在或已失效，请刷新队伍信息', '队伍邀请已过期，请刷新邀请列表', '队伍邀请已失效，请刷新邀请列表'].includes(reason);

    if (!resolved && !reply.buttons.length) {
      await failure();

      return;
    }
    const status =
      operation === 'teams.position' && reason === '该成员已经在此位置'
        ? '无需调整'
        : operation === 'teams.realm' && reason === '本次未取消境界门槛，请查询当前队伍要求'
          ? '门槛取消未生效'
          : list
            ? '查询未完成'
            : '操作未完成';
    const content = Format.createMarkdown().addText(`状态：${status}。`).addNewline().addText(reply.text);
    const allTips = [...tips, ...reply.advice.filter(tip => !tips.some(local => local.command === tip.command))];

    for (const tip of allTips) {
      if (footer.flat().some(action => action.command === tip.command)) {
        content.addNewline().addBlockquote(Format.createMarkdown().addText(tip.description));
      } else {
        appendMiddlewareAdvice(content, [tip]);
      }
    }
    const buttons = reply.buttons.filter(button => !footer.flat().some(action => action.command === button.command));

    await message.send(FormatGui({ ...frame, content, footer: [[...buttons, ...secondary], [backToTeam]] }));
  };

  return {
    frame,
    send,
    failure,
    render: adviceRenderer(render),
    handleError: async (error: unknown) => {
      const reason = getCommandBusinessErrorMessage(error);

      if (reason === undefined) {
        return false;
      }
      await render(withBusinessRecovery(operation, { title, heading: '', text: reason, buttons: [], advice: [] }));

      return true;
    }
  };
}

export function applicationSections(
  applications: { id: number; userId: number; userName: string | null; teamId?: number; createdAt?: string | null }[]
): BubbleSection[] {
  return applications.map(app => ({
    title: app.userName ?? '未知',
    id: app.userId,
    lines: ['状态：待队长审核', `申请编号：${app.id}`, ...(app.teamId ? [`队伍编号：${app.teamId}`] : []), `申请时间：${formatGameTime(app.createdAt)}`],
    actions: [
      { label: '查看信息', command: `/查看信息 ${app.userId}` },
      { label: '同意申请', command: `/队伍同意 ${app.id}` },
      { label: '拒绝申请', command: `/队伍拒绝 ${app.id}` }
    ]
  }));
}
export function sentApplicationSections(
  applications: { id: number; leaderName: string | null; teamId?: number; createdAt?: string | null }[],
  formatted = false
): BubbleSection[] {
  return applications.map(app => ({
    title: `${app.leaderName ?? '未知'}的队伍`,
    id: app.teamId,
    lines: ['状态：待队长审核', `申请编号：${app.id}`, `申请时间：${formatted ? (app.createdAt ?? '暂无') : formatGameTime(app.createdAt)}`],
    actions: [
      ...(!formatted && app.teamId ? [{ label: '查看队伍', command: `/队伍信息 ${app.teamId}` }] : []),
      { label: '取消申请', command: `/取消队伍申请 ${app.id}` }
    ]
  }));
}

export function workflowList(
  frame: { title: string; isPrivate: boolean; bid: string },
  sections: BubbleSection[],
  summary: BubbleSection,
  page: number,
  command: string,
  footer: BubbleAction[][],
  projectedCount?: number
) {
  const size = 2;
  const count = projectedCount ?? sections.length;
  const total = Math.max(1, Math.ceil(count / size));
  const current = Math.min(page, total);

  return buildBubble({
    ...frame,
    sections: [summary, ...(projectedCount === undefined ? sections.slice((current - 1) * size, current * size) : sections)],
    nav: total > 1 ? { current, total, count, command: `${command} {page}` } : undefined,
    footer
  });
}
