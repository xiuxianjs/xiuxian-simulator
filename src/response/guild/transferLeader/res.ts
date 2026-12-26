import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseGuildLeadershipTransfer } from '@src/api/bot/guild-member-lifecycle';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { backToGuild, guildMemberView, guildMembers } from '../memberView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').trim().match(/宗主转让\s+(\d+)/);
  const index = match ? parseInt(match[1], 10) : 0;
  const view = guildMemberView(e, 'guild.leadership-transfer', '宗主转让', index > 0, [guildMembers]);

  try {
    const loaded = await runRobotBusiness(
      e,
      'guild.leadership-transfer',
      { index },
      parseGuildLeadershipTransfer,
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    const d = loaded.data;
    const target = { title: d.guildName, id: d.guildId };

    if (d.outcome === 'transferred') {
      await view.send([
        {
          ...target,
          lines: [
            '状态：转让成功。',
            '新宗主：' + (d.targetName ?? '未知') + (d.targetUserId ? ' #' + d.targetUserId : ''),
            '你的职位：弟子',
            '冷却：宗门转让后7天。',
            d.message
          ]
        }
      ]);

      return;
    }
    if (d.outcome === 'confirmation_required') {
      if (!Number.isSafeInteger(index) || index < 1) {
        await view.pending();

        return;
      }
      const seconds = d.confirmationExpiresInSeconds ?? 60;

      await view.send(
        [
          {
            ...target,
            lines: [
              '状态：待确认转让。',
              '目标：' + (d.targetName ?? '以服务端确认信息为准'),
              '权限：仅现任宗主。',
              '职位：目标成为宗主，自己降为弟子。',
              '冷却：转让后7天。',
              '确认有效期：' + seconds + '秒',
              d.message
            ]
          }
        ],
        [[{ label: '确认转让', command: '/宗主转让 ' + index }], [{ command: '/取消宗主转让', label: '取消宗主转让' }, backToGuild]]
      );

      return;
    }
    await view.send([
      {
        ...target,
        lines: ['状态：请选择要转让宗主职位的成员。', '排序：本周活跃度（含职位加成），最多3人。', '权限：仅宗主，转让后自己降为弟子，宗门冷却7天。']
      },
      ...d.candidates.map(candidate => ({
        title: candidate.name,
        suffix: '· 候选序号 ' + candidate.index,
        lines: ['当前职位：' + candidate.roleName, '本周活跃：' + candidate.weeklyActivity, '累计贡献：' + candidate.contributionTotal],
        actions: [{ label: '预览转让', command: '/宗主转让 ' + candidate.index }]
      }))
    ]);
  } catch {
    await view.pending();
  }
});
