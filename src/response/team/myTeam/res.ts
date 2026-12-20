import { useMessage } from '@src/utils/useMessage';
import { sendSecondLayerLockedPage } from '@src/response/access/secondLayer';
import { parseBackendTeamInfo } from '@src/api/bot/team-info-queries';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { onResponse, useEvent } from 'alemonjs';
import { backToSocial, myApplications, myInvitations, teamPage, teamQueryView } from '../queryView';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();

  if (!/^(!|！|\/|#|＃)?(我的队伍|查看队伍)$/.test(e.MessageText ?? '')) {
    return;
  }
  const view = teamQueryView(e, 'teams.overview', '我的队伍', '/我的队伍');
  const { frame } = view;
  let loaded;

  try {
    loaded = await runRobotBusiness(e, 'teams.overview', {}, parseBackendTeamInfo, next, view.render, undefined, view.handleError);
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
  if (!team) {
    await message.send(
      buildBubble({
        ...frame,
        sections: [
          {
            lines: ['状态：你还没有加入任何队伍。', '说明：创建后你将成为队长，也可查看队伍列表后申请入队。'],
            actions: [
              { label: '创建队伍', command: '/创建队伍' },
              { label: '队伍列表', command: '/队伍列表' }
            ]
          }
        ],
        footer: [[myApplications, myInvitations, { label: '战斗记录', command: '/队伍战斗记录' }], [backToSocial]]
      })
    );

    return;
  }
  await message.send(teamPage(frame, team, true));
});
