import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildRoleAppoint } from '@src/api/bot/guild-role-action-robot-query';
import { selects } from '@src/response/config';
import { onResponse, useEvent, useMention } from 'alemonjs';
import { guildMemberView, guildMembers, roleOptions } from '../memberView';

export default onResponse(selects, async e => {
  const [mention] = useMention();
  const [, next] = useEvent();
  const text = e.MessageText?.trim() ?? '';
  const match = text.match(/^[!！/#＃]?设置身份为\s+(.+?)\s+(.+)$/);
  const [, roleName, targetArg] = match ?? [null, null, null];
  const view = guildMemberView(e, 'guild.role-appoint', '任命宗门职位', Boolean(match), [roleOptions, guildMembers]);

  try {
    const mentioned = await mention.findOne();
    const targetBid = mentioned?.count && mentioned.data?.UserId ? mentioned.data.UserId : undefined;
    const parsedTargetUid = targetArg && /^\d+$/.test(targetArg.trim()) ? parseInt(targetArg.trim(), 10) : null;
    const loaded = await runRobotBusiness(
      e,
      'guild.role-appoint',
      { roleName: match ? roleName : null, targetUid: match ? parsedTargetUid : null, targetBid: match ? targetBid : undefined },
      parseRobotGuildRoleAppoint,
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    const result = loaded.data;

    if (result.outcome === 'usage') {
      await view.send([
        {
          lines: [
            '状态：请选择成员与职位。',
            '使用方法：设置身份为 职位名 <UID|@目标>',
            '可用职位：' + result.roleList,
            '说明：须具有任命权限，任命时会检查职位上限。'
          ]
        }
      ]);

      return;
    }
    await view.send([
      {
        title: result.receipt.targetName ?? '宗门成员',
        id: result.receipt.targetUserId,
        lines: [
          '状态：任命成功。',
          '宗门：' + result.receipt.guildName + ' #' + result.receipt.guildId,
          ...(result.receipt.roleName ? ['新职位：' + result.receipt.roleName] : []),
          result.message
        ]
      }
    ]);
  } catch {
    await view.pending();
  }
});
