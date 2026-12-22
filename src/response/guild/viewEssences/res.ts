import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildEssences } from '@src/api/bot/guild-content-robot-query';
import { selects } from '@src/response/config';
import { listBubble } from '@src/response/presentation';
import { formatGameTime } from '@src/utils/gameTime';
import { onResponse, useEvent } from 'alemonjs';
import { guildContentView } from '../contentView';
import { backToGuild } from '../memberView';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').trim().match(/^[!！/#＃]?宗门精华(?:\s+(\d+))?$/);
  let page = match?.[1] ? parseInt(match[1], 10) : 1;

  if (page < 1 || !Number.isInteger(page)) {
    page = 1;
  }
  const refresh = (p: number) => ({ label: '刷新', command: '/宗门精华 ' + (Number.isSafeInteger(p) && p > 0 ? p : 1) });
  const view = guildContentView(e, 'guild.essences', '宗门精华', false, [refresh(page)]);

  try {
    const loaded = await runRobotBusiness(e, 'guild.essences', { page }, parseRobotGuildEssences, next, view.render, undefined, view.handleError);

    if (loaded.handled) {
      return;
    }
    const data = loaded.data;

    await message.send(
      listBubble({
        ...view.frame,
        title: '宗门精华 · ' + (data.guildName ?? '未知宗门'),
        items: [
          {
            plain: true,
            lines: [data.total ? '状态：共 ' + data.total + ' 条精华。' : '状态：暂无精华内容。', '管理权限：长老及以上或有授权的代理宗主。', '上限：20条。']
          },
          ...data.essences.map(item => ({
            title: '精华',
            id: item.id,
            lines: ['创建者：' + item.creatorName, '时间：' + formatGameTime(item.createdAt), item.content],
            actions: [{ label: '移除', command: '/移除精华 ' + item.id }]
          }))
        ],
        nav: data.totalPages > 1 ? { current: data.currentPage, total: data.totalPages, count: data.total, command: '/宗门精华 {page}' } : undefined,
        footer: [[refresh(data.currentPage), { label: '添加精华', command: '/添加精华' }], [backToGuild]]
      })
    );
  } catch {
    await view.pending();
  }
});
