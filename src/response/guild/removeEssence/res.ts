import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildContentAction } from '@src/api/bot/guild-content-action-robot-query';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { guildContentView, essenceList } from '../contentView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const match = (e.MessageText?.trim() ?? '').match(/^[!！/#＃]?移除精华\s+(\d+)$/);
  const essenceId = match ? Number(match[1]) : null;
  const view = guildContentView(e, 'guild.essence-remove', '移除宗门精华', essenceId !== null, [essenceList]);

  try {
    const loaded = await runRobotBusiness(
      e,
      'guild.essence-remove',
      { essenceId },
      value => parseRobotGuildContentAction(value, 'essence-remove'),
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    if (loaded.data.outcome === 'usage') {
      await view.send([
        {
          lines: [
            '状态：请选择要移除的精华。',
            '使用方法：移除精华 ID',
            'ID可通过"宗门精华"指令查看',
            '权限：长老及以上职位或有授权的代理宗主。',
            '条件：只能移除本宗门的精华。'
          ]
        }
      ]);

      return;
    }
    await view.send([{ title: '精华', id: essenceId ?? undefined, lines: ['状态：移除成功。', loaded.data.message] }]);
  } catch {
    await view.pending();
  }
});
