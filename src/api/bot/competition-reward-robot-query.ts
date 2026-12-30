export function parseRobotCompetitionReward(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('宗门大比领奖响应不完整');
  }
  const row = value as Record<string, unknown>;
  const rewards = row.rewards;

  if (
    rewards !== undefined &&
    (!Array.isArray(rewards) ||
      !rewards.every(
        item => item &&
          typeof item.season === 'string' &&
          item.season &&
          Number.isSafeInteger(item.amount) &&
          item.amount >= 0 &&
          typeof item.claimed === 'boolean' &&
          (item.rank === undefined || (Number.isSafeInteger(item.rank) && item.rank > 0))
      ))
  ) {
    throw new Error('宗门大比奖励明细不完整');
  }
  if (row.outcome === 'records' && Array.isArray(rewards)) {
    return { outcome: 'records' as const, rewards };
  }
  const receipt = row.receipt as Record<string, unknown> | undefined;

  if (
    typeof row.message !== 'string' ||
    !receipt ||
    Array.isArray(receipt) ||
    receipt.code !== 'SPIRIT_CRYSTAL' ||
    !Number.isInteger(receipt.changeAmount) ||
    Number(receipt.changeAmount) <= 0 ||
    !Number.isInteger(receipt.beforeAmount) ||
    !Number.isInteger(receipt.afterAmount) ||
    typeof receipt.detail !== 'string'
  ) {
    throw new Error('宗门大比领奖响应不完整');
  }

  if (Array.isArray(rewards) && (rewards.some(item => !item.claimed) || rewards.reduce((sum, item) => sum + item.amount, 0) !== receipt.changeAmount)) {
    throw new Error('宗门大比奖励明细与到账金额不一致');
  }

  return { outcome: 'claimed' as const, message: row.message, receipt, rewards: Array.isArray(rewards) ? rewards : [] };
}
