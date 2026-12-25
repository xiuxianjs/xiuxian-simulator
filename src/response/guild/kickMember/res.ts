import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildKick } from '@src/api/bot/guild-kick-robot-query';
import { selects } from '@src/response/config';
import { resolveRobotTarget } from '@src/utils/targetUid';
import { onResponse, useEvent, useMention } from 'alemonjs';
import { guildMemberView, guildMembers, backToGuild } from '../memberView';

export default onResponse(selects, async e => {
  const [mention] = useMention();
  const [, next] = useEvent();
  const text = e.MessageText?.trim() ?? '';
  const match = text.match(/^[!！/#＃]?踢出成员(?:\s+(.+))?$/);

  if (!match) {
    return;
  }
  const view = guildMemberView(e, 'guild.kick', '踢出成员', Boolean(match[1]), [guildMembers]);

  try {
    const target = match[1] ? await resolveRobotTarget(text, mention) : null;
    const loaded = await runRobotBusiness(
      e,
      'guild.kick',
      { mode: match[1] ? 'action' : 'directory', target },
      parseRobotGuildKick,
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    const result = loaded.data;

    if (result.outcome === 'no_target') {
      await view.send(
        [{ lines: ['状态：未能确定操作对象。', '说明：请选择当前可踢出成员。'] }],
        [[{ label: '查看可踢出成员', command: '/踢出成员' }], [backToGuild]]
      );

      return;
    }
    if (result.outcome === 'result') {
      await view.send([
        {
          title: result.receipt.targetName ?? '宗门成员',
          id: result.receipt.targetUserId,
          lines: ['状态：踢出成功。', '宗门：' + result.receipt.guildName + ' #' + result.receipt.guildId, result.message]
        }
      ]);

      return;
    }
    await view.send([
      {
        plain: true,
        lines: [
          result.members.length ? '状态：请选择可踢出成员。' : '状态：当前没有可踢出的成员，或您没有踢人权限。',
          ...(result.members.length ? ['说明：踢出后成员离开当前宗门。'] : [])
        ]
      },
      ...result.members.map(member => ({
        title: member.userName,
        id: member.userId,
        lines: ['当前职位：' + member.roleName],
        actions: [{ label: '踢出', command: '/踢出成员 ' + member.userId }]
      }))
    ]);
  } catch {
    await view.pending();
  }
});
