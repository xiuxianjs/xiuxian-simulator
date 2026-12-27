import { parseGuildRoleOptions } from './guild-role-options-queries';
import { parseGuildMemberMutation } from './guild-member-lifecycle';

export function parseRobotGuildKick(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('踢出成员响应不完整');
  }
  const row = value as Record<string, unknown>;

  if (row.outcome === 'preview') {
    const q = row.quote as Record<string, unknown>;

    if (
      !q ||
      typeof q.name !== 'string' ||
      typeof q.guildName !== 'string' ||
      !q.guildName ||
      typeof q.target !== 'number' ||
      !Number.isSafeInteger(q.target) ||
      q.target < 1 ||
      typeof q.reference !== 'string' ||
      !/^r1_[a-z0-9]+_gk_[a-z0-9]+_[a-f0-9]{24}$/.test(q.reference) ||
      [...('/踢出成员 确认 ' + q.reference)].length > 80
    ) {
      throw new Error('踢出预览无效');
    }

    return { outcome: 'preview' as const, name: q.name, target: q.target, guildName: q.guildName, reference: q.reference };
  }
  if (row.outcome === 'no_target') {
    return { outcome: 'no_target' as const };
  }
  if (row.outcome === 'directory') {
    const data = parseGuildRoleOptions(row.data);

    if (data.membershipStatus !== 'joined') {
      throw new Error('踢出成员响应不完整');
    }

    return {
      outcome: 'directory' as const,
      members: data.kickableMembers.map(member => ({
        userId: member.userId,
        roleName: member.roleName ?? '弟子',
        userName: member.userExists ? `${member.name}（${member.realmName ?? '未知'}）` : '未知'
      }))
    };
  }
  if (row.outcome !== 'result' || typeof row.message !== 'string' || parseGuildMemberMutation(row.receipt).outcome !== 'kicked') {
    throw new Error('踢出成员响应不完整');
  }

  return { outcome: 'result' as const, message: row.message, receipt: parseGuildMemberMutation(row.receipt) };
}
