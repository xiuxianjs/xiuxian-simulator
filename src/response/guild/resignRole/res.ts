import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildRoleResign } from '@src/api/bot/guild-role-action-robot-query';
import { selects } from '@src/response/config';
import { parsePositiveUid } from '@src/utils/targetUid';
import { onResponse, useMention, useEvent } from 'alemonjs';
import { guildMemberView, guildMembers, backToGuild } from '../memberView';

export default onResponse(selects, async e => {
  const [mention] = useMention();
  const [, next] = useEvent();
  const text = e.MessageText?.trim() ?? '';
  const match = text.match(/^[!！/#＃]?卸任(?:\s+(.+))?$/);

  if (!match) {
    return;
  }
  const directoryOnly = !match[1];
  const view = guildMemberView(e, 'guild.role-resign', '宗门卸任', !directoryOnly, [guildMembers]);

  try {
    const numeric = match[1] ? text.match(/(\d+)/)?.[1] : undefined;
    const targetUserId = numeric ? parsePositiveUid(numeric) : null;
    const mentioned = match[1] && !numeric ? await mention.findOne() : null;
    const targetBid = mentioned?.count && mentioned.data?.UserId ? mentioned.data.UserId : undefined;
    const loaded = await runRobotBusiness(
      e,
      'guild.role-resign',
      { mode: directoryOnly ? 'directory' : 'action', targetUid: targetUserId, targetBid },
      parseRobotGuildRoleResign,
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    const result = loaded.data;

    if (result.outcome === 'confirmation') {
      if (!e.uid) {
        await view.pending();

        return;
      }
      await view.send(
        [
          {
            lines: [
              '状态：确认要卸任当前职位吗？',
              '结果：卸任后将成为弟子。',
              '宗主卸任会自动选择继任者；宗门只有1人时宗主不能卸任。',
              '请在60秒内再次点击确认。'
            ]
          }
        ],
        [[{ label: '确认卸任', command: '/卸任 ' + e.uid }], [backToGuild]]
      );

      return;
    }
    if (result.outcome === 'result') {
      await view.send([
        {
          title: result.receipt.targetName ?? '宗门成员',
          id: result.receipt.targetUserId,
          lines: [
            '状态：卸任成功。',
            '宗门：' + result.receipt.guildName + ' #' + result.receipt.guildId,
            ...(result.receipt.roleName ? ['新职位：' + result.receipt.roleName] : []),
            result.message
          ]
        }
      ]);

      return;
    }
    const { members, operatorRole, operatorUserId } = result;
    const targets = members.filter(member => member.userId === operatorUserId ? operatorRole !== '弟子' : member.canDemote && ['副宗主', '长老'].includes(member.roleName)
    );

    await view.send([
      {
        plain: true,
        lines: [
          targets.length ? '状态：选择卸任对象。' : '状态：暂无可卸任成员。',
          '当前身份：' + operatorRole,
          ...(operatorRole === '弟子' && !targets.length ? ['您是弟子，没有可操作的卸任对象'] : []),
          '说明：卸任后成为弟子。'
        ]
      },
      ...targets.map(member => ({
        title: member.userName,
        id: member.userId,
        lines: ['当前职位：' + member.roleName, '变更后：弟子'],
        actions: [{ label: member.userId === operatorUserId ? '自行卸任' : '卸任', command: '/卸任 ' + member.userId }]
      }))
    ]);
  } catch {
    await view.pending();
  }
});
