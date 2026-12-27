/** v2 success only contains the committed reward summary, including zero values. */
export function parseRobotNewcomerTaskReward(value: unknown): { spiritCrystal: number; vipExpYuan: number; claimedCount?: number } {
  const data = value as Record<string, unknown> | null;

  if (!data || !Number.isSafeInteger(data.spiritCrystal) || !Number.isSafeInteger(data.vipExpYuan)) {
    throw new Error('新人任务领奖响应不完整');
  }

  const count = data.claimedCount;

  if (count !== undefined && (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 1)) {
    throw new Error('新人任务批领奖励档数无效');
  }

  return { ...(count === undefined ? {} : { claimedCount: count }), spiritCrystal: data.spiritCrystal as number, vipExpYuan: data.vipExpYuan as number };
}
