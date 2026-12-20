import type { parseBackendTeamInfo } from '@src/api/bot/team-info-queries';
import type { BubbleSection, BubbleAction } from '@src/response/presentation';
import { buildBubble } from '@src/response/presentation';
import { appendMiddlewareAdvice, sendMiddlewareReply } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { teamRecoveryTips } from '@src/response/teamRecovery';
import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';

type Team = NonNullable<ReturnType<typeof parseBackendTeamInfo>['team']>;
export const backToTeam = { label: '返回我的队伍', command: '/我的队伍' };
export const backToTeamList = { label: '返回队伍列表', command: '/队伍列表' };
export const backToSocial = { label: '返回道友往来', command: '/更多 社交' };
export const myApplications = { label: '我的申请', command: '/我的队伍申请' };
export const myInvitations = { label: '我的邀请', command: '/我的队伍邀请' };

export function teamSections(team: Team, overview: boolean): BubbleSection[] {
  const { actions } = team;
  const leader = overview ? team.ownMembershipLeader : team.isLeader;
  const sections: BubbleSection[] = [
    {
      title: `${team.leaderName}的队伍`,
      id: team.teamId,
      lines: [
        !team.exists ? '状态：队伍信息已失效。' : team.isMember ? `状态：已入队 · ${leader ? '队长' : '队员'}` : '状态：未加入该队伍。',
        `人数：${team.memberCount}/${team.maxMembers}`,
        ...(team.membersToRemove > 0 ? [`需调整成员：${team.membersToRemove} 人`] : []),
        `境界门槛：${team.minRealmName ?? '无'}`,
        `类型：${team.targetInfo?.teamType === 'matching_team' ? '匹配队伍' : '普通队伍'}`,
        ...(team.targetInfo?.targetName ? [`目标：${team.targetInfo.targetName}`] : []),
        ...(!overview && actions.canApply
          ? ['说明：提交申请后按队长设置自动审批或等待审核。']
          : !team.isMember && team.exists
            ? ['入队条件：当前无法申请，请查看其他队伍。']
            : [])
      ],
      actions: !overview && actions.canApply ? [{ label: '申请入队', command: `/加入队伍 ${team.teamId}` }] : undefined
    }
  ];

  if (overview && actions.canManageMembers) {
    sections.push({
      title: '成员管理',
      lines: ['权限：仅队长可操作。', '转让：交接队长权限，原队长继续留队。', '踢出：目标退出队伍。', '调整位置：目标位置已有队员时互换。']
    });
  }

  for (const member of team.members) {
    const pet = member.spiritPet;

    sections.push({
      title: member.userName,
      id: member.userId,
      suffix: member.isLeader ? '· 队长' : '· 队员',
      lines: [
        `出战位置：${member.position} 号位`,
        ...(pet ? [`灵宠：${pet.name ? `${pet.name} · ${pet.position} 号位` : `不出战${pet.reason ? `（${pet.reason}）` : ''}`}`] : [])
      ],
      actions: [
        ...(overview && actions.canManageMembers
          ? [
              { label: '调整位置', command: `/队伍位置设置 ${member.uid} `, autoEnter: false },
              ...(!member.isLeader
                ? [
                    { label: '转让队长', command: `/转让队长 ${member.uid}` },
                    { label: '踢出队员', command: `/队伍踢出 ${member.uid}` }
                  ]
                : [])
            ]
          : [{ label: '查看信息', command: `/查看信息 ${member.userId}` }])
      ]
    });
  }

  return sections;
}

export function teamPage(frame: { title: string; isPrivate: boolean; bid: string }, team: Team, overview: boolean) {
  const { actions } = team;
  const activities: BubbleAction[] = [
    ...(actions.canInvite ? [{ label: '邀请入队', command: '/邀请入队 ', autoEnter: false }] : []),
    ...(actions.canUseTeamMail ? [{ label: '队伍飞信', command: '/飞信 队伍' }] : []),
    ...(actions.canViewDungeon ? [{ label: '查看秘境', command: '/查看秘境' }] : []),
    ...(actions.canViewInvitations ? [myInvitations] : [])
  ];

  const sections = teamSections(team, overview);

  if (activities.length) {
    sections.push({ title: '队伍互动', lines: [], actions: activities.slice(0, 3) });
  }
  if (activities.length > 3) {
    sections.push({ lines: [], actions: activities.slice(3) });
  }
  if (actions.canReviewApplications) {
    sections.push({ title: '队伍管理', lines: [], actions: [{ label: '入队申请', command: '/我的队伍申请' }] });
  }
  if (overview && actions.canManageMembers) {
    sections.push({
      title: '境界门槛',
      lines: [`当前：${team.minRealmName ?? '无'}`, '影响：之后入队按新门槛校验，当前成员继续留队。'],
      actions: [{ label: '设置门槛', command: '/设置队伍境界门槛 ', autoEnter: false }]
    });
  }
  if (actions.canLeave) {
    const leader = overview ? team.ownMembershipLeader : team.isLeader;

    sections.push({
      title: '离开队伍',
      lines: [
        !team.exists
          ? '影响：解除本人的失效成员记录。'
          : leader
            ? '影响：你将退出队伍；若还有有效队员，按出战位置顺序继任队长。'
            : '影响：仅本人退出，其余成员继续留队。'
      ],
      actions: [{ label: '离开队伍', command: '/离开队伍' }]
    });
  }
  if (overview && actions.canDisband) {
    sections.push({
      title: '解散队伍',
      lines: ['权限：仅队长可操作。', '影响：所有成员退出，原队伍及申请记录移除，待处理邀请失效。'],
      actions: [{ label: '解散队伍', command: '/解散队伍' }]
    });
  }

  return buildBubble({
    ...frame,
    sections,
    footer: overview
      ? [
          [
            { label: '队伍列表', command: '/队伍列表' },
            { label: '战斗记录', command: '/队伍战斗记录' }
          ],
          [backToSocial]
        ]
      : [[backToTeam], [backToTeamList]]
  });
}

type TeamQuery = 'teams.overview' | 'teams.info' | 'teams.list';
export function teamQueryView(event: GameEvent, operation: TeamQuery, title: string, retry: string) {
  const [message] = useMessage(event);
  const frame = { title, isPrivate: isPrivateEvent(event), bid: event.UserId };
  const back = operation === 'teams.overview' ? backToSocial : backToTeam;
  const renderReason = async (reason: string, failed = false) => {
    const tips = teamRecoveryTips(operation, reason);
    const content = Format.createMarkdown().addText(`状态：${reason}`);

    for (const tip of tips) {
      if (tip.command === back.command || tip.command === retry) {
        content.addNewline().addBlockquote(Format.createMarkdown().addText(tip.description));
      } else {
        appendMiddlewareAdvice(content, [tip]);
      }
    }
    await message.send(
      FormatGui({
        ...frame,
        content,
        footer: [[...(failed ? [{ label: '重试', command: retry }] : []), ...(operation === 'teams.list' ? [myApplications, myInvitations] : [])], [back]]
      })
    );
  };
  const failure = () => renderReason(`${title}加载失败，请稍后再试。`, true);
  const refusal = async (reply: RobotMiddlewareReply) => {
    if (
      reply.buttons.length ||
      reply.advice.length ||
      reply.quote ||
      reply.blocks?.length ||
      reply.rawLines ||
      reply.nav ||
      reply.shortages?.length ||
      reply.treasureEffects
    ) {
      await sendMiddlewareReply(
        event,
        { ...reply, title, buttons: [...reply.buttons.filter(button => button.command !== back.command), back] },
        'footer',
        true
      );

      return;
    }
    if (
      ['page 必须为正整数', '队伍列表参数无效，请使用：/队伍列表 [页码]', '队伍信息参数无效，请使用：/队伍信息 [队伍编号]', 'teamId必须为正整数'].includes(
        reply.text
      )
    ) {
      await renderReason(reply.text, true);

      return;
    }
    await failure();
  };

  return {
    frame,
    failure,
    renderReason,
    render: adviceRenderer(refusal),
    handleError: async (error: unknown) => {
      const reason = getCommandBusinessErrorMessage(error);

      if (reason === undefined) {
        return false;
      }
      await refusal({ title, heading: '', text: reason, buttons: [], advice: [] });

      return true;
    }
  };
}
