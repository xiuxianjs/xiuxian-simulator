import { requireTeamObject } from '@src/api/bot/team-actions';

/** The approve/accept operations return TeamView, including the resulting team ID. */
export function parseJoinedTeam(value: unknown): number {
  const data = requireTeamObject(value, '队伍处理');

  if (!Number.isSafeInteger(data.id) || Number(data.id) <= 0) {
    throw new Error('队伍处理响应不完整');
  }

  return Number(data.id);
}
