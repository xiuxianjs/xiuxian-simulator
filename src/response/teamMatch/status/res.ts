import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseBackendTeamMatchSnapshot } from '@src/api/bot/team-match-queries';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { matchView, matchStatus, matchCancel, matchActiveFooter, matchStrategy } from '../view';

export default onResponse(selects, async e => {
  if (!/^[!！/#＃]?匹配状态$/.test(e.MessageText ?? '')) {
    return;
  }
  const [, next] = useEvent();
  const view = matchView(e, 'team-match.snapshot');

  try {
    const loaded = await runRobotBusiness(e, 'team-match.snapshot', {}, parseBackendTeamMatchSnapshot, next, view.render, undefined, view.handleError);

    if (loaded.handled) {
      return;
    }
    const data = loaded.data;

    if (data === null) {
      await view.reason('当前未查到有效匹配记录', '结果待核对');

      return;
    }
    const timed = data.waitedSeconds >= data.timeoutSeconds;

    await view.send(
      [
        {
          lines: [
            timed ? '状态：已达到提示时限，结果待核对。' : '状态：匹配中',
            `目标：${data.targetLabel}`,
            `已等待：${data.waitedSeconds}秒`,
            `时限：${data.timeoutSeconds}秒`,
            `当前策略：${matchStrategy(data.phase)}`,
            timed ? '说明：等待时限已到，核对当前队伍与服务端通知确认结果。' : '说明：匹配策略随等待阶段调整。'
          ],
          actions: [{ ...matchStatus, label: '刷新状态' }, matchCancel]
        }
      ],
      matchActiveFooter
    );
  } catch {
    await view.failure();
  }
});
