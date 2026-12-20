import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseTeamAcknowledgement } from '@src/api/bot/team-actions';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { teamWorkflowView } from '../workflowView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();

  if (!/^[!！/#＃]?解散队伍$/.test(e.MessageText ?? '')) {
    return;
  }
  const view = teamWorkflowView(e, 'teams.disband', '解散队伍');

  try {
    const loaded = await runRobotBusiness(
      e,
      'teams.disband',
      {},
      value => parseTeamAcknowledgement(value, 'disbanded'),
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
          '状态：队伍已解散。',
          '成员去向：所有原队员及队长已退出原队伍。',
          '影响：原队伍及其申请记录已移除，待处理邀请失效。',
          '说明：可重新创建队伍或申请加入其他队伍。'
        ]
      }
    ]);
  } catch {
    await view.failure();
  }
});
