import { Ok, useGuild, useMember } from 'alemonjs';
import { withNotificationTimeout } from '@src/notification/channel';
import type { GameEvent } from '@src/types/event';

type Player = { id: number; name: string; active: boolean[]; date?: string };
export type View = {
  members: number;
  registered: number;
  dates: string[];
  active: number[];
  limit: number;
  used: number;
  remaining: number;
  nextMembers: number;
  nextActive: number;
  nextLimit: number;
  missingMembers: number;
  missingActive: number;
  players?: Player[];
  page: number;
  pages: number;
  recipient?: number;
  name?: string;
  days?: number;
  reference?: string;
  granted: boolean;
};

export function decode(raw: unknown): View {
  const v = raw as View;

  if (
    !v ||
    ![
      v.members,
      v.registered,
      v.limit,
      v.used,
      v.remaining,
      v.nextLimit,
      v.nextActive,
      v.nextMembers,
      v.missingActive,
      v.missingMembers,
      v.page,
      v.pages
    ].every(n => Number.isSafeInteger(n) && n >= 0) ||
    !Array.isArray(v.dates) ||
    v.dates.length !== 7 ||
    !v.dates.every(d => /^\d\d-\d\d$/.test(d)) ||
    !Array.isArray(v.active) ||
    v.active.length !== 7 ||
    !v.active.every(Number.isSafeInteger) ||
    (v.players !== undefined &&
      (!Array.isArray(v.players) ||
        v.players.length > 5 ||
        !v.players.every(
          p => Number.isSafeInteger(p.id) &&
            typeof p.name === 'string' &&
            Array.isArray(p.active) &&
            p.active.length === 7 &&
            p.active.every(a => typeof a === 'boolean') &&
            (!p.date || /^\d{4}-\d{2}-\d{2}$/.test(p.date))
        ))) ||
    (v.reference !== undefined && !/^r1_[a-z0-9]+_qb_[a-z0-9]+_[0-9a-f]{24}$/.test(v.reference))
  ) {
    throw new Error('群主福利数据无效');
  }

  return v;
}

// Private actions share the original QQ owner verification, without extending it.
const groups = new Map<string, { botId: string; id: string; role: 'owner'; expires: number }>();

export async function currentGroup(e: GameEvent, botId: string, privateChat: boolean) {
  const cacheKey = JSON.stringify([botId, privateChat ? e.UserId : (e.DirectUserId ?? e.UserId)]);
  const session = groups.get(cacheKey);
  const groupId = privateChat ? session?.id : e.Target?.scope === 'group' ? e.Target.targetId : undefined;

  if (!groupId || (privateChat && (!session || session.expires <= Date.now()))) {
    groups.delete(cacheKey);

    return undefined;
  }
  const context = { Platform: e.Platform, BotId: botId, Target: { platform: e.Platform, BotId: botId, scope: 'group' as const, targetId: groupId } };
  let role = privateChat ? session?.role : e.Role;

  if (!privateChat && !role) {
    const [member] = useMember(context);
    const info = await withNotificationTimeout(() => member.info({ userId: e.UserId }), 10000);

    if (info.code !== Ok || !info.data?.Role || info.data.UserId !== e.UserId) {
      throw new Error('群身份查询失败');
    }
    role = info.data.Role;
  }
  if (role !== 'owner') {
    if (session?.id === groupId) {
      groups.delete(cacheKey);
    }

    return false;
  }
  const [guild] = useGuild(context);
  const result = await withNotificationTimeout(() => guild.info(), 10000);
  const members = result.data?.MemberCount;

  if (result.code !== Ok || result.data?.GuildId !== groupId || !members || !Number.isSafeInteger(members) || members < 1) {
    throw new Error('群人数查询失败');
  }
  if (privateChat) {
    // The owner or active group may have changed while QQ returned the population.
    if (!session || groups.get(cacheKey) !== session || session.expires <= Date.now()) {
      return undefined;
    }
  } else {
    for (const [k, r] of groups) {
      if (r.expires <= Date.now() || (r.botId === botId && r.id === groupId)) {
        groups.delete(k);
      }
    }
    groups.set(cacheKey, { botId, id: groupId, role, expires: Date.now() + 15 * 60_000 });
  }

  return { groupId, role, members };
}
