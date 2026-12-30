export function competitionChallengeArguments(text: string) {
  const match = text
    .trim()
    .replace(/^(!|！|\/|#|＃)?\s*/, '')
    .match(/^挑战宗门\s+(\d+)$/);
  const value = match ? Number(match[1]) : null;

  return { target: match ? { defenderGuildId: Number.isFinite(value) ? value : null } : null };
}
export function parseRobotCompetitionChallenge(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('宗门大比挑战响应不完整');
  }
  const row = value as Record<string, unknown>;

  if (row.outcome === 'usage') {
    return { outcome: 'usage' as const };
  }
  const receipt = row.receipt as Record<string, unknown> | undefined;

  if (
    row.outcome !== 'result' ||
    typeof row.message !== 'string' ||
    !receipt ||
    Array.isArray(receipt) ||
    typeof receipt.message !== 'string' ||
    typeof receipt.won !== 'boolean' ||
    !Number.isInteger(receipt.remaining) ||
    Number(receipt.remaining) < 0 ||
    (receipt.logId !== undefined && typeof receipt.logId !== 'string')
  ) {
    throw new Error('宗门大比挑战响应不完整');
  }

  const { defenderGuildId, defenderGuildName, scoreBefore, scoreAfter, automatic } = receipt;
  const details: string[] = [];

  if (defenderGuildId !== undefined) {
    if (
      !Number.isSafeInteger(defenderGuildId) ||
      Number(defenderGuildId) < 1 ||
      typeof defenderGuildName !== 'string' ||
      !Number.isSafeInteger(scoreBefore) ||
      !Number.isSafeInteger(scoreAfter) ||
      typeof automatic !== 'boolean'
    ) {
      throw new Error('挑战结算信息不完整');
    }
    details.push(`对手：${defenderGuildName} #${defenderGuildId}`, `本宗积分：${scoreBefore} → ${scoreAfter}`);
    if (automatic) {
      details.push('对方未配置参赛成员，自动获胜。');
    }
    if (Array.isArray(receipt.lineup)) {
      for (const side of ['A', 'B']) {
        const slots = receipt.lineup.filter(
          unit => unit?.side === side && !unit.spiritPetId && typeof unit.name === 'string' && Number.isSafeInteger(unit.position)
        );

        if (slots.length) {
          details.push((side === 'A' ? '本宗' : '对方') + '阵容：' + slots.map(unit => `${unit.position}号位 ${unit.name}`).join('、'));
        }
      }
    }
  }

  return { outcome: 'result' as const, message: row.message, details, battleLogId: typeof receipt.logId === 'string' ? receipt.logId : null };
}
