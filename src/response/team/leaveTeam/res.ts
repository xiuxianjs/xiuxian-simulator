import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseTeamAcknowledgement } from '@src/api/bot/team-actions';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { teamWorkflowView } from '../workflowView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();

  if (!/^[!！/#＃]?离开队伍$/.test(e.MessageText ?? '')) {
    return;
  }
  const view = teamWorkflowView(e, 'teams.leave', '离开队伍');

  try {
    const loaded = await runRobotBusiness(
      e,
      'teams.leave',
      {},
      value => parseTeamAcknowledgement(value, 'left'),
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    await view.send([
      {
        lines: [
          '状态：你已离开队伍。',
          '影响：本人的原队伍成员身份已解除。',
          '成员去向：其余成员仍留在原队伍；有效队伍的队长离开时，由仍在队中的有效成员按出战位置顺序继任。',
          '说明：若原队伍已无有效成员，队伍将不再对外可用。'
        ]
      }
    ]);
  } catch {
    await view.failure();
  }
});
