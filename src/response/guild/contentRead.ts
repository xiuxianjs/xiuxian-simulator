import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildContent } from '@src/api/bot/guild-content-robot-query';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { guildContentView, noticePage, introPage } from './contentView';
import { backToGuild } from './memberView';

export function guildContentRead(field: 'notice' | 'intro') {
  return onResponse(selects, async e => {
    const [, next] = useEvent();
    const name = field === 'notice' ? '公告' : '简介';
    const action = field === 'notice' ? noticePage : introPage;
    const view = guildContentView(e, field === 'notice' ? 'guild.notice' : 'guild.intro', '宗门' + name, false, [action]);

    try {
      const loaded = await runRobotBusiness(
        e,
        field === 'notice' ? 'guild.notice' : 'guild.intro',
        {},
        parseRobotGuildContent,
        next,
        view.render,
        undefined,
        view.handleError
      );

      if (loaded.handled) {
        return;
      }
      const data = loaded.data;
      const content = data[field];

      await view.send(
        [
          {
            title: data.guildName || '宗门',
            lines: [
              content?.trim() ? '状态：已发布' + name + '。' : '状态：暂无宗门' + name + '。',
              ...(content?.trim() ? [content] : []),
              '编辑权限：宗主、副宗主或有授权的代理宗主。'
            ]
          }
        ],
        [[{ label: '编辑' + name, command: '/设置宗门' + name }], [backToGuild]]
      );
    } catch {
      await view.pending();
    }
  });
}
