import { parseJoinedTeam } from '@src/api/bot/team-decision-result';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { teamWorkflowView } from '../workflowView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').match(/^[!！/#＃]?队伍邀请同意\s+(\d+)$/);

  if (!match) {
    return;
  }
  const id = Number(match[1]).toString();
  const view = teamWorkflowView(e, 'teams.invitation-accept', '同意队伍邀请');

  try {
    const loaded = await runRobotBusiness(e, 'teams.invitation-accept', { invitationId: id }, parseJoinedTeam, next, view.render, undefined, view.handleError);

    if (loaded.handled) {
      return;
    }
    await view.send([{ lines: ['状态：已接受邀请，加入队伍。', `邀请编号：${id}`, `队伍编号：${loaded.data}`] }]);
  } catch {
    await view.failure();
  }
});
