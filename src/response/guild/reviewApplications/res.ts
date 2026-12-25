import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseGuildReview } from '@src/api/bot/guild-review-queries';
import { selects } from '@src/response/config';
import { listBubble } from '@src/response/presentation';
import { formatGameTime } from '@src/utils/gameTime';
import { onResponse, useEvent } from 'alemonjs';
import { guildApplicationView, guildHome, guildDirectory } from '../applicationView';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').match(/^[!！/#＃]?宗门审核(?:\s+(\d+))?$/);
  let page = match?.[1] ? parseInt(match[1], 10) : 1;

  if (page < 1 || !Number.isInteger(page)) {
    page = 1;
  }
  const refresh = (p: number) => ({ label: '刷新审核', command: '/宗门审核 ' + (Number.isSafeInteger(p) && p > 0 ? p : 1) });
  const view = guildApplicationView(e, 'guild.review-applications', '宗门审核', false, [refresh(page)]);

  try {
    const loaded = await runRobotBusiness(e, 'guild.review-applications', { page }, parseGuildReview, next, view.render, undefined, view.handleError);

    if (loaded.handled) {
      return;
    }
    const data = loaded.data;

    if (!data.hasGuild || !data.canReview) {
      await view.send(
        [
          {
            lines: [
              data.hasGuild ? '状态：无审核权限。' : '状态：尚未加入宗门。',
              ...(data.hasGuild ? ['当前职位：' + (data.roleName ?? '未知'), '条件：长老及以上或服务端授权的代理宗主。'] : [])
            ]
          }
        ],
        data.hasGuild ? [[guildHome]] : [[guildDirectory], [guildHome]]
      );

      return;
    }
    const rows = data.applications.map(app => ({
      title: app.userName ?? '未知',
      id: app.userId,
      lines: ['状态：待审核', '境界：' + (app.realmName ?? '未知'), '申请编号：' + app.id, '申请时间：' + formatGameTime(app.createdAt)],
      actions:
        app.userId > 0
          ? [
              { label: '同意', command: '/宗门审核同意 ' + app.userId },
              { label: '拒绝', command: '/宗门审核拒绝 ' + app.userId }
            ]
          : []
    }));

    await message.send(
      listBubble({
        ...view.frame,
        title: '宗门审核 · ' + (data.guildName ?? '未知宗门'),
        items: [
          {
            plain: true,
            lines: [
              data.total ? '状态：待审核 ' + data.total + ' 条。' : '状态：暂无待审核的申请。',
              '审核身份：' + (data.isDeputy ? '代理宗主' : (data.roleName ?? '未知'))
            ]
          },
          ...rows
        ],
        nav: data.totalPages > 1 ? { current: data.currentPage, total: data.totalPages, count: data.total, command: '/宗门审核 {page}' } : undefined,
        footer: [[refresh(data.currentPage)], [guildHome]]
      })
    );
  } catch {
    await view.pending();
  }
});
