import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { companionActivityView } from './activityView';
import { backToCompanion } from './queryView';

export function companionRewardResponse(
  operation: 'companion.claim-daily' | 'companion.claim-month-card',
  title: string,
  decode: (value: unknown) => string[]
) {
  return onResponse(selects, async e => {
    const [, next] = useEvent();
    const view = companionActivityView(e, title);

    try {
      const response = await runRobotBusiness(e, operation, {}, decode, next, view.render, undefined, view.handleError);

      if (response.handled) {
        return;
      }
      const [recipient, ...remaining] = response.data;
      const progress = operation === 'companion.claim-daily' ? remaining.shift() : undefined;
      const ownership = remaining.pop();
      const other = operation === 'companion.claim-daily' ? { label: '代领月卡', command: '/道侣月卡' } : { label: '代签到', command: '/道侣签到' };

      await view.send(
        [
          { lines: ['状态：领取成功。', recipient, ...(progress ? [progress] : [])] },
          { title: '本次奖励', lines: [...(remaining.length ? remaining : ['状态：本次无额外奖励明细。']), ...(ownership ? [ownership] : [])] }
        ],
        [[other], [backToCompanion]]
      );
    } catch {
      await view.pending();
    }
  });
}
