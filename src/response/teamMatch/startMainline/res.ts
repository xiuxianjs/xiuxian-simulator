import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseTeamMatchStartView } from '@src/api/bot/team-match-start';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { matchView, matchStatus, matchCancel, matchActiveFooter } from '../view';

export default onResponse(selects, async e => {
  const match = (e.MessageText ?? '').trim().match(/^(!|！|\/|#|＃)?匹配主线(?:\s+([\s\S]*))?$/);
  const [, next] = useEvent();
  const view = matchView(e, 'team-match.start-mainline');

  try {
    const loaded = await runRobotBusiness(
      e,
      'team-match.start-mainline',
      { input: String(match?.[2] ?? '').trim() },
      parseTeamMatchStartView,
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    const { targetLabel, waitedSeconds, timeoutSeconds, strategy } = loaded.data;

    await view.send(
      [
        {
          lines: [
            '状态：已进入匹配。',
            `目标：${targetLabel}`,
            ...(waitedSeconds === undefined ? [] : [`已等待：${waitedSeconds}秒`]),
            ...(timeoutSeconds === undefined ? [] : [`时限：${timeoutSeconds}秒`]),
            ...(strategy ? [`当前策略：${strategy}`] : []),
            '说明：匹配结果将通过通知告知，可刷新状态或取消等待。'
          ],
          actions: [matchStatus, matchCancel]
        }
      ],
      matchActiveFooter
    );
  } catch {
    await view.failure();
  }
});
