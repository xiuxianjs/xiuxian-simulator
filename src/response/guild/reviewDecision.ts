import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildApplicationDecision } from '@src/api/bot/guild-application-robot-query';
import { resolveRobotTarget } from '@src/utils/targetUid';
import { selects } from '@src/response/config';
import { onResponse, useEvent, useMention } from 'alemonjs';
import { guildApplicationView, guildHome, guildMembers, reviewApplications } from './applicationView';

export function reviewDecision(approve: boolean) {
  return onResponse(selects, async e => {
    const [mention] = useMention();
    const [, next] = useEvent();
    const operation = approve ? 'guild.application-approve' : 'guild.application-reject';
    const action = approve ? '同意' : '拒绝';
    const view = guildApplicationView(e, operation, '宗门审核 · ' + action, true, [reviewApplications, guildMembers]);

    try {
      const target = await resolveRobotTarget(e.MessageText ?? '', mention);
      const loaded = await runRobotBusiness(e, operation, { target }, parseRobotGuildApplicationDecision, next, view.render, undefined, view.handleError);

      if (loaded.handled) {
        return;
      }
      const result = loaded.data;

      if (result.outcome === 'no_target') {
        await view.send([{ lines: ['状态：未能确定审核对象。', '说明：请从本宗门当前待审核申请中选择有效玩家。'] }], [[reviewApplications], [guildHome]]);

        return;
      }
      const receipt = result.receipt;

      if (receipt.outcome !== (approve ? 'approved' : 'rejected')) {
        await view.pending();

        return;
      }
      await view.send([
        {
          title: receipt.applicantName,
          id: receipt.applicantId,
          lines: [
            '状态：' + action + '成功。',
            '宗门编号：' + receipt.guildId,
            '申请编号：' + receipt.applicationId,
            result.message,
            approve ? '结果：玩家已成功加入宗门。' : '结果：本次入宗申请已拒绝。'
          ]
        }
      ]);
    } catch {
      await view.pending();
    }
  });
}
