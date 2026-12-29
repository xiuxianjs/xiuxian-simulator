export { parseCheckInHub } from './checkin-hub';
type LoginProgress = { activityDay: number; deadline: string; claimedDays: number };
export type RobotNewcomerLogin = Partial<LoginProgress> &
  ({ code: 'ALL_CLAIMED' } | { code: 'NO_CLAIMABLE' } | { code: 'OK'; data: { claimDay: number; spiritCrystal: number; grantedItems: string[] } });
export function parseRobotNewcomerLogin(value: unknown): RobotNewcomerLogin {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('新人登录领奖响应不完整');
  }
  const row = value as Record<string, unknown>;

  const { activityDay, deadline, claimedDays } = row;
  const progress: Partial<LoginProgress> = {};

  if (activityDay !== undefined || deadline !== undefined || claimedDays !== undefined) {
    if (
      typeof activityDay !== 'number' ||
      !Number.isSafeInteger(activityDay) ||
      activityDay < 1 ||
      activityDay > 14 ||
      typeof deadline !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(deadline) ||
      typeof claimedDays !== 'number' ||
      !Number.isSafeInteger(claimedDays) ||
      claimedDays < 1 ||
      claimedDays > 7
    ) {
      throw new Error('新人狂欢进度无效');
    }
    Object.assign(progress, { activityDay, deadline, claimedDays });
  }

  if (row.code === 'ALL_CLAIMED' || row.code === 'NO_CLAIMABLE') {
    if (progress.claimedDays !== undefined && (row.code === 'ALL_CLAIMED') !== (progress.claimedDays === 7)) {
      throw new Error('新人狂欢领取状态不一致');
    }

    return { code: row.code, ...progress };
  }
  if (row.code !== 'OK' || !row.data || typeof row.data !== 'object' || Array.isArray(row.data)) {
    throw new Error('新人登录领奖响应不完整');
  }
  const d = row.data as Record<string, unknown>;

  if (
    typeof d.claimDay !== 'number' ||
    !Number.isSafeInteger(d.claimDay) ||
    d.claimDay < 1 ||
    d.claimDay > 7 ||
    (progress.activityDay !== undefined && d.claimDay !== Math.min(progress.activityDay, 7)) ||
    typeof d.spiritCrystal !== 'number' ||
    !Number.isSafeInteger(d.spiritCrystal) ||
    d.spiritCrystal < 0 ||
    !Array.isArray(d.grantedItems) ||
    !d.grantedItems.every(v => typeof v === 'string')
  ) {
    throw new Error('新人登录领奖响应不完整');
  }

  return { code: 'OK', ...progress, data: { claimDay: d.claimDay, spiritCrystal: d.spiritCrystal, grantedItems: d.grantedItems } };
}
