import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseGuildRoleOptions } from '@src/api/bot/guild-role-options-queries';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { guildMemberView, guildMembers, backToGuild } from '../memberView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const view = guildMemberView(e, 'guild.role-options', '宗门改职', false, [{ label: '刷新职位', command: '/宗门改职' }, guildMembers]);

  try {
    const loaded = await runRobotBusiness(e, 'guild.role-options', {}, parseGuildRoleOptions, next, view.render, undefined, view.handleError);

    if (loaded.handled) {
      return;
    }
    const d = loaded.data;

    if (d.membershipStatus !== 'joined') {
      await view.send([{ lines: [d.membershipStatus === 'not_joined' ? '状态：尚未加入宗门。' : '状态：成员职位加载失败。'] }]);

      return;
    }
    const rows = d.members.filter(member => member.userId !== e.uid);

    await view.send(
      [
        {
          plain: true,
          lines: [
            rows.length ? '状态：选择成员与可任命职位。' : '状态：暂无可管理成员。',
            '宗门：' + d.guildName,
            '职位：' + d.roles.map(role => role.name).join('、'),
            '说明：任命权限及职位名额由宗门规则校验。'
          ]
        },
        ...rows.map(member => ({
          title: member.userExists ? (member.name ?? '未知') : '未知',
          id: member.userId,
          lines: [
            '当前职位：' + (member.isDeputy ? '代理宗主' : (member.roleName ?? '弟子')),
            '境界：' + (member.realmName ?? '未知'),
            '状态：' + (member.appointableRoles.length ? '可调整职位' : '暂无可任命职位')
          ],
          actions: member.appointableRoles
            .map(role => ({ label: role.name, command: '/设置身份为 ' + role.name + ' ' + member.userId }))
            .filter(action => [...action.command].length <= 80)
        }))
      ],
      [[{ label: '刷新职位', command: '/宗门改职' }, guildMembers], [backToGuild]]
    );
  } catch {
    await view.pending();
  }
});
