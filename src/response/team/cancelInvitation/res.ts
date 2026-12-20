import { requireTeamObject } from '@src/api/bot/team-actions';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { teamWorkflowView } from '../workflowView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').match(/^[!！/#＃]?取消队伍邀请\s+(\d+)$/);

  if (!match) {
    return;
  }
  const id = Number(match[1]).toString();
  const view = teamWorkflowView(e, 'teams.invitation-cancel', '取消队伍邀请');

  try {
    const loaded = await runRobotBusiness(
      e,
      'teams.invitation-cancel',
      { invitationId: id },
      value => {
        const data = requireTeamObject(value, '取消队伍邀请');

        if (data.outcome !== 'cancelled') {
          throw new Error('队伍邀请响应不完整');
        }

        return data;
      },
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    await view.send([{ lines: ['状态：已取消邀请。', `邀请编号：${id}`, '说明：本次待处理邀请已撤回。'] }]);
  } catch {
    await view.failure();
  }
});
