import { requestBackend, writeContext } from './client';
import type { BackendRequestContext } from './context';
import type { TeamInvitationInbox } from '../schemas/team-invitation-inbox';

export async function refreshBackendTeamInvitations(bid: string | undefined, uid: number, request?: BackendRequestContext): Promise<TeamInvitationInbox> {
  if (!bid) {
    throw new Error('操作缺少平台身份');
  }
  const context = writeContext(request);
  const data = await requestBackend(bid, 'post_players_id_team_invitations_refresh', { path: { id: uid }, ...context });

  return parseBackendTeamInvitationInbox(data);
}

export function parseBackendTeamInvitationInbox(value: unknown): TeamInvitationInbox {
  const data = value as TeamInvitationInbox;
  const nullableText = (value: unknown) => value === null || typeof value === 'string';

  if (
    !data?.access ||
    typeof data.access.ok !== 'boolean' ||
    !nullableText(data.access.realmName) ||
    !Array.isArray(data.invitations) ||
    data.invitations.some(
      row => !row ||
        !Number.isSafeInteger(row.id) ||
        row.id <= 0 ||
        !Number.isSafeInteger(row.teamId) ||
        row.teamId <= 0 ||
        !nullableText(row.leaderName) ||
        !nullableText(row.inviterName) ||
        !nullableText(row.createdAt) ||
        (row.createdAt !== null && !Number.isFinite(new Date(row.createdAt).getTime()))
    )
  ) {
    throw new Error('队伍邀请接口返回不完整');
  }

  return data;
}

export function parseTeamInvitationPage(value: unknown, requested: number) {
  if (!value || typeof value !== 'object' || !('total' in value)) {
    return { ...parseBackendTeamInvitationInbox(value), total: undefined };
  }
  const { total } = value;

  if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0 || 'access' in value) {
    throw new Error('队伍邀请页总数无效');
  }
  const data = parseBackendTeamInvitationInbox({ ...value, access: { ok: true, realmName: null } });
  const current = Math.min(requested, Math.max(1, Math.ceil(total / 2)));

  if (data.invitations.length !== Math.min(2, total - (current - 1) * 2)) {
    throw new Error('队伍邀请分页不完整');
  }

  return { ...data, total };
}
