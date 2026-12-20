import { parseJoinedTeam } from '@src/api/bot/team-decision-result';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { teamWorkflowView } from '../workflowView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').match(/^[!！/#＃]?队伍同意\s+(\d+)$/);

  if (!match) {
    return;
  }
  const id = Number(match[1]).toString();
  const view = teamWorkflowView(e, 'teams.application-approve', '同意入队申请');

  try {
    const loaded = await runRobotBusiness(
      e,
      'teams.application-approve',
      { applicationId: id },
      parseJoinedTeam,
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    await view.send([{ lines: ['状态：已同意该玩家的入队申请。', `申请编号：${id}`, `队伍编号：${loaded.data}`, '说明：申请人已加入队伍。'] }]);
  } catch {
    await view.failure();
  }
});
