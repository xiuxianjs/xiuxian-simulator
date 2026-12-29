import { getBackendActivityPoints } from '@src/api/bot/activity-points-queries';
import { presentActivityPoints } from '@src/api/bot/activity-points-robot';
import type { CodeResult } from '@src/types/result';
import { logger } from 'alemonjs';

export type ActivityPointsPageData = ReturnType<typeof presentActivityPoints>;
export type ActivityPointsTaskItem = ActivityPointsPageData['tasks'][number];
export type ActivityPointsRewardItem = ActivityPointsPageData['rewards'][number];

export type ActivityPointsPageResult = CodeResult<'OK', 'INVALID_USER' | 'LOAD_FAILED', ActivityPointsPageData>;

export default async function App(params: { uid?: number; bid?: string; type: 'daily' | 'weekly' }): Promise<ActivityPointsPageResult> {
  if (!params.uid) {
    return { code: 'INVALID_USER' };
  }

  try {
    const rewardInfo = await getBackendActivityPoints(params.bid, params.uid, params.type);

    return { code: 'OK', data: presentActivityPoints(rewardInfo) };
  } catch (error) {
    logger.error(`查看${params.type === 'daily' ? '日常' : '周常'}活跃失败:`, error);

    return { code: 'LOAD_FAILED' };
  }
}
