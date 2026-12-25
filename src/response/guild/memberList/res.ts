import { formatGameDate } from '@src/utils/gameTime';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseGuildMembers } from '@src/api/bot/queries';
import { selects } from '@src/response/config';
import { listBubble } from '@src/response/presentation';
import { onResponse, useEvent } from 'alemonjs';
import { guildMemberView, backToGuild } from '../memberView';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').trim().match(/^[!！/#＃]?宗门成员列表(?:\s+(\d+))?$/);
  const page = Math.max(1, Number(match?.[1] ?? 1));
  const refresh = (p: number) => ({ label: '刷新成员', command: '/宗门成员列表 ' + (Number.isSafeInteger(p) && p > 0 ? p : 1) });
  const view = guildMemberView(e, 'guild.members', '宗门成员', false, [refresh(page)]);

  try {
    const loaded = await runRobotBusiness(e, 'guild.members', { page }, parseGuildMembers, next, view.render, undefined, view.handleError);

    if (loaded.handled) {
      return;
    }
    const d = loaded.data;

    if (d.membershipStatus !== 'joined') {
      await view.send(
        [{ lines: [d.membershipStatus === 'not_joined' ? '状态：尚未加入宗门。' : '状态：成员列表加载失败。'] }],
        d.membershipStatus === 'not_joined' ? [[{ label: '查看宗门列表', command: '/宗门列表' }], [backToGuild]] : undefined
      );

      return;
    }
    const items = d.members.map(member => ({
      title: member.userName,
      id: member.userId,
      suffix: '· ' + (member.isDeputy ? '代理宗主' : member.roleName),
      lines: [
        '状态：' + (member.userId === e.uid ? '本人' : member.isOnLeave ? '请假中' : '在宗成员'),
        ...(member.isOnLeave && member.leaveEndAt ? ['请假至：' + formatGameDate(member.leaveEndAt)] : []),
        '日活：' + member.dailyActivity + ' · 周活：' + member.weeklyActivity,
        '累计贡献：' + member.contributionTotal
      ],
      actions:
        member.userId !== e.uid && member.userId > 0
          ? [
              { label: '查看', command: '/查看信息 ' + member.userId },
              { label: '飞信', command: '/发飞信 ' + member.userId + ' ' }
            ]
          : []
    }));

    await message.send(
      listBubble({
        ...view.frame,
        title: '宗门成员 · ' + d.guildName,
        items: [{ plain: true, lines: [d.total ? '状态：共 ' + d.total + ' 位成员。' : '状态：暂无成员记录。'] }, ...items],
        nav: d.totalPages > 1 ? { current: d.page, total: d.totalPages, count: d.total, command: '/宗门成员列表 {page}' } : undefined,
        footer: [[refresh(d.page), { label: '宗门飞信', command: '/飞信 宗门' }], [backToGuild]]
      })
    );
  } catch {
    await view.pending();
  }
});
