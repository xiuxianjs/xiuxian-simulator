import { useMessage } from '@src/utils/useMessage';
import { sendSecondLayerLockedPage } from '@src/response/access/secondLayer';
import { parseBackendTeamInfo } from '@src/api/bot/team-info-queries';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { teamPage, teamQueryView } from '../queryView';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').match(/^(!|！|\/|#|＃)?队伍信息\s*(\d+)?$/);
  const teamId = match?.[2] ? Number(match[2]) : undefined;
  const validId = teamId !== undefined && Number.isSafeInteger(teamId) && teamId > 0;
  const view = teamQueryView(e, 'teams.info', '队伍信息', validId ? `/队伍信息 ${teamId}` : '/队伍信息');
  const { frame } = view;
  let loaded;

  try {
    loaded = await runRobotBusiness(
      e,
      'teams.info',
      { teamId: teamId ? teamId.toString() : '' },
      value => {
        const data = parseBackendTeamInfo(value);

        if (teamId && data.team && data.team.teamId !== teamId) {
          throw new Error('队伍编号不一致');
        }

        return data;
      },
      next,
      view.render,
      undefined,
      view.handleError
    );
  } catch {
    await view.failure();

    return;
  }
  if (loaded.handled) {
    return;
  }
  const { access, team } = loaded.data;

  if (!access.ok) {
    sendSecondLayerLockedPage({ bid: frame.bid, isPrivate: frame.isPrivate, message, title: frame.title, realmName: access.realmName });

    return;
  }
  if (!team?.exists) {
    await view.renderReason(!team && !teamId ? '你当前没有加入任何队伍' : '队伍不存在');

    return;
  }
  await message.send(teamPage(frame, team, false));
});
