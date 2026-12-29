import { useMessage } from '@src/utils/useMessage';
import { parseTeamApplicationPage } from '@src/api/bot/team-application-page';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { backToTeam } from '../queryView';
import { applicationSections, teamWorkflowView, workflowList } from '../workflowView';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').match(/^[!！/#＃]?(?:处理)?队伍申请(?:\s+(\d+))?$/);

  if (!match) {
    return;
  }
  const requested = Number(match[1] ?? 1);
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const view = teamWorkflowView(e, 'teams.applications', '队伍申请', `/队伍申请 ${page}`);

  try {
    const loaded = await runRobotBusiness(
      e,
      'teams.applications',
      { pageOnly: true, page },
      value => {
        if (value && typeof value === 'object' && 'error' in value && typeof value.error === 'string') {
          return { error: value.error };
        }

        return parseTeamApplicationPage(value, page);
      },
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    if ('error' in loaded.data) {
      await view.render({ title: '', heading: '', text: loaded.data.error ?? '', buttons: [], advice: [] });

      return;
    }
    const { applications, leaderName, teamId } = loaded.data;

    const count = loaded.data.total ?? applications.length;

    await message.send(
      workflowList(
        view.frame,
        applicationSections(applications),
        {
          title: `${leaderName}的队伍`,
          id: teamId,
          lines: [
            count ? `状态：${count} 条待处理入队申请。` : '状态：暂无入队申请。',
            '说明：同意后申请人加入队伍，拒绝后结束本次申请。'
          ]
        },
        page,
        '/队伍申请',
        [[backToTeam]],
        loaded.data.total
      )
    );
  } catch {
    await view.failure();
  }
});
