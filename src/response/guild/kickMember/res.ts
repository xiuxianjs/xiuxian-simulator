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
    const ref = match[1]?.match(/^确认\s+(r1_[a-z0-9]+_gk_[a-z0-9]+_[a-f0-9]{24})$/)?.[1];

    if (match[1]?.startsWith('确认 ') && !ref) {
      await view.send([{ lines: ['状态：确认编号无效，请重新选择成员。'] }], [[guildMembers, backToGuild]]);

      return;
    }
    const target = !ref && match[1] ? await resolveRobotTarget(text, mention) : null;
    const loaded = await runRobotBusiness(
      e,
      'guild.kick',
      ref ? { mode: 'confirm', reference: ref } : { mode: match[1] ? 'preview' : 'directory', target },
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

    if (result.outcome === 'preview') {
      await view.send(
        [
          {
            title: result.name || '宗门成员',
            id: result.target,
            lines: ['宗门：' + result.guildName, '影响：该成员将离开宗门，重新加入需再次申请。', '时限：60 秒内有效。'],
            actions: [{ label: '确认踢出', command: '/踢出成员 确认 ' + result.reference }]
          }
        ],
        [[{ label: '取消并返回成员列表', command: '/宗门成员列表' }, backToGuild]]
      );

      return;
    }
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
        actions: [{ label: '预览踢出', command: '/踢出成员 ' + member.userId }]
      }))
    ]);
  } catch {
    await view.pending();
  }
});
