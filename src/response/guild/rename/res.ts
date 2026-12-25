import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildSetting } from '@src/api/bot/guild-settings-robot-query';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { guildContentView, guildDetails } from '../contentView';
import { backToGuild } from '../memberView';

const edit = { label: '填写新宗门名称', command: '/宗门改名 ', autoEnter: false };

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').match(/^[!！/#＃]?宗门改名\s+(.+?)$/);
  const name = match?.[1] ? match[1].trim() : null;
  const view = guildContentView(e, 'guild.rename', '宗门改名', name !== null, [guildDetails], edit);

  try {
    const loaded = await runRobotBusiness(
      e,
      'guild.rename',
      { name },
      value => parseRobotGuildSetting(value, 'rename'),
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    if (loaded.data.outcome === 'usage') {
      await view.send(
        [
          {
            lines: [
              '状态：请输入新的宗门名称。',
              '使用格式：/宗门改名 新宗门名',
              '权限：仅宗主。',
              '要求：宗门名称限制2-6个字，只能包含中文、英文和数字，需通过内容审核。',
              '消耗：更名卡 ×1。'
            ]
          }
        ],
        [[edit, guildDetails], [backToGuild]]
      );

      return;
    }
    const d = loaded.data.receipt;

    await view.send([
      { lines: ['状态：改名成功。', ...('guildName' in d && d.guildName ? ['宗门名称：' + d.guildName] : []), '消耗：更名卡 ×1。', loaded.data.message] }
    ]);
  } catch {
    await view.pending();
  }
});
