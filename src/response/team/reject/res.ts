import { parseTeamAcknowledgement } from '@src/api/bot/team-actions';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { teamWorkflowView } from '../workflowView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').match(/^[!！/#＃]?队伍拒绝\s+(\d+)$/);

  if (!match) {
    return;
  }
  const id = Number(match[1]).toString();
  const view = teamWorkflowView(e, 'teams.application-reject', '拒绝入队申请');

  try {
    const loaded = await runRobotBusiness(
      e,
      'teams.application-reject',
      { applicationId: id },
      value => parseTeamAcknowledgement(value, 'rejected'),
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    await view.send([{ lines: ['状态：已拒绝该玩家的入队申请。', `申请编号：${id}`, '说明：本次申请已结束。'] }]);
  } catch {
    await view.failure();
  }
});
