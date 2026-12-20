import type { GameEvent } from '@src/types/event';
import { buildBubble } from '@src/response/presentation';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { backToTeam } from './queryView';

// Matches service.StandardTeamMaxMembers. Server validation remains authoritative.
export const STANDARD_TEAM_POSITIONS = [1, 2, 3] as const;

export function memberTargetLabel(uid: string | number | undefined, mentioned: boolean): string {
  const id = Number(uid);

  return Number.isSafeInteger(id) && id > 0 ? `目标：道友 #${id}` : mentioned ? '目标：本次 @ 的道友' : '目标：本次选定的队员';
}

export function memberCandidates(event: GameEvent, command: '转让队长' | '队伍踢出' | '队伍位置设置', ids: number[], position?: number, reason?: string) {
  const effect =
    command === '转让队长' ? '目标接任队长，原队长继续留队。' : command === '队伍踢出' ? '目标退出队伍，其他成员继续留队。' : '目标位置已有队员时互换。';

  return buildBubble({
    title: `${command} · 当前队员`,
    bid: event.UserId,
    isPrivate: isPrivateEvent(event),
    sections: [
      {
        lines: [
          ids.length ? '状态：请选择操作对象。' : reason === '暂时无法读取候选，请稍后再试。' ? '状态：候选加载失败，请稍后再试。' : '状态：暂无可选队员。',
          '权限：仅队长可操作。',
          ...(position === undefined ? [] : [`目标位置：${position} 号位`]),
          `影响：${effect}`
        ]
      },
      ...ids.map(uid => ({
        title: '队员',
        id: uid,
        lines: [],
        actions: [{ label: command, command: `/${command} ${uid}${position === undefined ? '' : ` ${position}`}` }]
      }))
    ],
    footer: [[backToTeam]]
  });
}
