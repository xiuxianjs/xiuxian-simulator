import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotTeamApplicationCancel } from '@src/api/bot/team-application-cancel-result';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { backToTeam, backToTeamList, myApplications } from '../queryView';
import { sentApplicationSections, teamWorkflowView } from '../workflowView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').match(/^[!！/#＃]?取消队伍申请\s*(\d+)?$/);

  if (!match) {
    return;
  }
  const applicationId = match[1] ? Number(match[1]).toString() : '';
  const listing = !applicationId || applicationId === '0';
  const view = teamWorkflowView(e, 'teams.application-cancel', '取消队伍申请', listing ? '/取消队伍申请' : undefined);
  const footer = [[myApplications, backToTeamList], [backToTeam]];

  try {
    const loaded = await runRobotBusiness(
      e,
      'teams.application-cancel',
      { applicationId },
      parseRobotTeamApplicationCancel,
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    const result = loaded.data;

    switch (result.code) {
      case 'LIST':
        await view.send(
          [
            {
              lines: [
                `状态：${result.data.applications.length} 条待审核申请。`,
                '说明：取消仅撤回待审核申请，不会退出当前队伍。',
                '使用方法：/取消队伍申请 申请编号'
              ]
            },
            ...sentApplicationSections(result.data.applications, true)
          ],
          footer
        );

        return;
      case 'NO_PENDING':
        await view.send([{ lines: ['状态：无待处理申请。', result.data.message, '说明：取消申请只影响待审核申请，不会退出已经加入的队伍。'] }], footer);

        return;
      case 'CANCEL_OK':
        await view.send(
          [{ lines: ['状态：取消成功。', result.data.message, ...(listing ? [] : [`申请编号：${applicationId}`]), '说明：您可以继续申请其他队伍。'] }],
          footer
        );

        return;
      case 'CANCEL_FAILED':
        await view.send(
          [
            {
              lines: [
                '状态：取消失败。',
                result.data.message,
                ...(listing ? [] : [`申请编号：${applicationId}`]),
                '原因：申请编号不存在、申请已被处理或申请不属于您。',
                '说明：旧编号失效不等于本次取消成功，以当前申请和成员状态为准。'
              ]
            }
          ],
          footer
        );

        return;
      default:
        await view.failure();
    }
  } catch {
    await view.failure();
  }
});
