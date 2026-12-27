export interface RobotActivityHub {
  guildDashboard?: { Lines: string[]; Buttons: { Label: string; Action: string; Target: number }[] };
  guildSecretRealmWar: {
    phase: string;
    activeStartAt: string;
    activeEndAt: string;
    maxAttackPerWeek: number;
    remainingAttackCount: number;
    guild?: {
      name: string;
      outputBonusPct: number;
      occupation?: { source: string; top: number; high: number; low: number; total: number };
    } | null;
  };
  access: { hasGuild: boolean };
  newcomerVisible: boolean;
  giftCodesVisible: boolean;
  fishingBossEventId?: string;
  pursuitAvailable?: boolean;
  springVisible?: boolean;
  planeActivityVisible?: boolean;
}

/** Decode the bubble projection; never fetch missing activity, catalog or realm data. */
export function parseRobotActivityHub(value: unknown): RobotActivityHub {
  const row = value as RobotActivityHub | null;
  const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n);

  if (!row || typeof row.access?.hasGuild !== 'boolean' || typeof row.newcomerVisible !== 'boolean' || typeof row.giftCodesVisible !== 'boolean') {
    throw new Error('活动总览响应不完整');
  }
  const war = row.guildSecretRealmWar;

  if (
    !war ||
    typeof war.phase !== 'string' ||
    typeof war.activeStartAt !== 'string' ||
    typeof war.activeEndAt !== 'string' ||
    !finite(war.maxAttackPerWeek) ||
    !finite(war.remainingAttackCount)
  ) {
    throw new Error('活动总览响应不完整');
  }
  if (war.guild) {
    if (typeof war.guild.name !== 'string' || !finite(war.guild.outputBonusPct)) {
      throw new Error('活动总览响应不完整');
    }
    const occupation = war.guild.occupation;

    if (occupation && (typeof occupation.source !== 'string' || ![occupation.top, occupation.high, occupation.low, occupation.total].every(finite))) {
      throw new Error('活动总览响应不完整');
    }
  }

  return {
    ...(Array.isArray(row.guildDashboard?.Lines) &&
    row.guildDashboard.Lines.every(line => typeof line === 'string') &&
    Array.isArray(row.guildDashboard.Buttons)
      ? { guildDashboard: row.guildDashboard }
      : {}),
    guildSecretRealmWar: war,
    access: { hasGuild: row.access.hasGuild },
    newcomerVisible: row.newcomerVisible,
    giftCodesVisible: row.giftCodesVisible,
    fishingBossEventId: row.fishingBossEventId,
    pursuitAvailable: row.pursuitAvailable,
    ...(row.springVisible === true ? { springVisible: true } : {}),
    planeActivityVisible: row.planeActivityVisible
  };
}
