import { formatGameTime } from '@src/utils/gameTime';
import { useMessage } from '@src/utils/useMessage';
import { sendSecondLayerLockedPage } from '@src/response/access/secondLayer';
import { parseTeamInvitationPage } from '@src/api/bot/team-invitation-inbox';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { backToTeam, backToTeamList } from '../queryView';
import { teamWorkflowView, workflowList } from '../workflowView';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').match(/^[!！/#＃]?我的队伍邀请(?:\s+(\d+))?$/);

  if (!match) {
    return;
  }
  const requested = Number(match[1] ?? 1);
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const view = teamWorkflowView(e, 'teams.invitations', '我的队伍邀请', `/我的队伍邀请 ${page}`);

  try {
    const loaded = await runRobotBusiness(e, 'teams.invitations', { pageOnly: true, page }, value => parseTeamInvitationPage(value, page), next, view.render, undefined, view.handleError);

    if (loaded.handled) {
      return;
    }
    const { access, invitations } = loaded.data;

    if (!access.ok) {
      sendSecondLayerLockedPage({ ...view.frame, message, realmName: access.realmName ?? '未知' });

      return;
    }
    const count = loaded.data.total ?? invitations.length;

    await message.send(
      workflowList(
        view.frame,
        invitations.map(inv => ({
          title: `${inv.leaderName ?? '未知'}的队伍`,
          id: inv.teamId,
          lines: ['状态：待本人处理', `邀请编号：${inv.id}`, `邀请人：${inv.inviterName ?? '未知'}`, `时间：${formatGameTime(inv.createdAt)}`],
          actions: [
            { label: '查看队伍', command: `/队伍信息 ${inv.teamId}` },
            { label: '同意邀请', command: `/队伍邀请同意 ${inv.id}` },
            { label: '拒绝邀请', command: `/队伍邀请拒绝 ${inv.id}` }
          ]
        })),
        {
          lines: [
            count ? `状态：收到 ${count} 条待处理邀请。` : '状态：暂无待处理的队伍邀请。',
            '说明：邀请有效期为24小时，同意后按当前入队条件核验。'
          ]
        },
        page,
        '/我的队伍邀请',
        [[backToTeamList], [backToTeam]],
        loaded.data.total
      )
    );
  } catch {
    await view.failure();
  }
});
