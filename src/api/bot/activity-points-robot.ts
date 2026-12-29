import { BackendAPIError } from './client';
import { parseBackendActivityPoints } from './activity-points-queries';
import { parseBackendActivityClaim, parseBackendActivityClaimAll } from './activity-points-claim';
import { displayCurrencyText } from '@src/constants/currency';

export function parseRobotActivityPoints(value: unknown, type: 'daily' | 'weekly') {
  return presentActivityPoints(parseBackendActivityPoints(value, type));
}

export function presentActivityPoints(data: ReturnType<typeof parseBackendActivityPoints>) {
  return {
    currentPoints: data.currentPoints,
    treasureMapsUnavailableReason: data.treasureMapsUnavailableReason,
    taskRewardsCanClaim: data.taskRewardsCanClaim ?? false,
    tasks: data.tasks.map(task => ({
      taskId: task.taskId,
      name: task.name,
      description: task.description,
      activityPoints: task.activityPoints,
      targetValue: task.targetValue,
      currentValue: task.currentValue,
      completed: task.completed,
      rewardName: task.rewardName ?? '',
      rewardQuantity: task.rewardQuantity
    })),
    rewards: data.rewards.map(reward => ({
      requiredPoints: reward.requiredPoints,
      name: displayCurrencyText(reward.name),
      quantity: reward.quantity,
      category: reward.category,
      claimed: reward.claimed,
      canClaim: reward.canClaim,
      treasureMapQuantity: reward.treasureMapQuantity ?? 0,
      treasureMapGranted: reward.treasureMapGranted === true,
      treasureMapClaimable: reward.treasureMapClaimable === true,
      treasureMapBackfillOnly: reward.treasureMapBackfillOnly === true
    }))
  };
}
export function parseRobotActivityClaim(value: unknown) {
  const data = parseBackendActivityClaim(value);

  return {
    userName: data.userName,
    requiredPoints: data.requiredPoints,
    treasureMapBackfillOnly: data.treasureMapBackfillOnly === true,
    rewards: data.issued.map(reward => ({ name: displayCurrencyText(reward.name), amount: reward.amount }))
  };
}
export function parseRobotActivityClaimAll(value: unknown) {
  const data = parseBackendActivityClaimAll(value);

  return {
    userName: data.claimed[0]?.userName ?? data.userName ?? '',
    taskRewards: (data.taskRewards ?? []).map(reward => ({ name: displayCurrencyText(reward.name), amount: reward.amount })),
    partial: data.partial,
    claimed: data.claimed.map(item => ({
      requiredPoints: item.requiredPoints,
      rewards: item.issued.map(reward => ({ name: displayCurrencyText(reward.name), amount: reward.amount }))
    })),
    ...(data.error ? { error: data.error } : {})
  };
}

export function activityClaimFailureText(error: unknown, type: 'daily' | 'weekly', requiredPoints: number) {
  const label = type === 'daily' ? '日常' : '周常';

  if (error instanceof BackendAPIError) {
    const reasons: Record<string, string> = {
      IDEMPOTENCY_IN_PROGRESS: '领取处理中，请先查看活跃奖励状态。',
      ACTIVITY_ALREADY_CLAIMED: `${label}活跃度 ${requiredPoints} 点奖励已领取。`,
      ACTIVITY_INSUFFICIENT_POINTS: `${label}活跃度不足，当前活跃度未达到 ${requiredPoints} 点。`,
      ACTIVITY_REWARD_NOT_FOUND: '未找到对应的活跃度奖励配置。',
      NOT_FOUND: '未找到用户信息。'
    };

    if (reasons[error.code]) {
      return reasons[error.code];
    }
  }

  return `${label}活跃奖励领取结果待核对，请先查看领取状态。`;
}
