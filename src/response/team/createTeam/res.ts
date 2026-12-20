import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseTeamCreated } from '@src/api/bot/team-actions';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { backToTeam } from '../queryView';
import { teamWorkflowView } from '../workflowView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();

  if (!/^[!！/#＃]?创建队伍$/.test(e.MessageText ?? '')) {
    return;
  }
  const view = teamWorkflowView(e, 'teams.create', '创建队伍');

  try {
    const loaded = await runRobotBusiness(e, 'teams.create', {}, parseTeamCreated, next, view.render, undefined, view.handleError);

    if (loaded.handled) {
      return;
    }
    await view.send(
      [
        {
          title: '新队伍',
          id: loaded.data.teamId,
          lines: ['状态：队伍创建成功。', '身份：你是队长。', '说明：可邀请道友加入，也可审核入队申请。'],
          actions: [
            { label: '邀请入队', command: '/邀请入队 ', autoEnter: false },
            { label: '申请列表', command: '/队伍申请' }
          ]
        }
      ],
      [[backToTeam]]
    );
  } catch {
    await view.failure();
  }
});
