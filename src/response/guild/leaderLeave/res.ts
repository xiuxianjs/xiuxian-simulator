import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildLeaderLeave } from '@src/api/bot/guild-leave-robot-query';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { guildMemberView, guildMembers } from '../memberView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const view = guildMemberView(e, 'guild.leader-leave', '宗主请假', true, [guildMembers]);

  try {
    const loaded = await runRobotBusiness(e, 'guild.leader-leave', {}, parseRobotGuildLeaderLeave, next, view.render, undefined, view.handleError);

    if (loaded.handled) {
      return;
    }
    const { receipt, message } = loaded.data;

    await view.send([
      {
        title: receipt.guildName,
        id: receipt.guildId,
        lines: [
          '状态：请假成功。',
          '期限：3天。',
          '当前职位：宗主（请假中）。',
          '代理人：' + (receipt.targetName ?? '未知') + (receipt.targetUserId ? ' #' + receipt.targetUserId : ''),
          '代理人原职位：' + (receipt.roleName ?? '未知'),
          '规则：每周一次，期间由代理人代行权限。',
          message
        ]
      }
    ]);
  } catch {
    await view.pending();
  }
});
