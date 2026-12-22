import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildContentAction } from '@src/api/bot/guild-content-action-robot-query';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { guildContentView, noticePage, introPage, essenceList } from './contentView';
import { backToGuild } from './memberView';

export function guildContentEdit(action: 'notice-set' | 'intro-set' | 'essence-add') {
  const operation = `guild.${action}` as const;
  const name = action === 'notice-set' ? '公告' : action === 'intro-set' ? '简介' : '精华';
  const command = action === 'essence-add' ? '添加精华' : '设置宗门' + name;
  const limit = action === 'intro-set' ? 30 : 50;
  const recovery = action === 'notice-set' ? noticePage : action === 'intro-set' ? introPage : essenceList;
  const edit = { label: '填写内容', command: '/' + command + ' ', autoEnter: false };
  const matchPattern = new RegExp('^[!！/#＃]?' + command + '\\s+([\\s\\S]+)$');

  return onResponse(selects, async e => {
    const [, next] = useEvent();
    const match = (e.MessageText?.trim() ?? '').match(matchPattern);
    const content = match ? match[1].trim() : null;
    const view = guildContentView(e, operation, command, content !== null, [recovery], edit);

    try {
      const loaded = await runRobotBusiness(
        e,
        operation,
        { content },
        value => parseRobotGuildContentAction(value, action),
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
                '状态：待填写内容。',
                '使用方法：' + command + ' 内容',
                name + '内容不能超过' + limit + '字，常用汉字、字母、数字和空格各算1，表情可能占2。',
                '权限：' + (action === 'essence-add' ? '长老及以上职位' : '副宗主及以上职位') + '或有授权的代理宗主。',
                ...(action === 'essence-add' ? ['限制：最多20条精华。'] : []),
                '要求：内容需通过审核。'
              ]
            }
          ],
          [[edit, recovery], [backToGuild]]
        );

        return;
      }
      const receipt = loaded.data.receipt;

      await view.send([
        {
          lines: [
            '状态：' + (action === 'essence-add' ? '添加成功。' : '设置成功。'),
            ...('id' in receipt && receipt.id !== null ? ['精华编号：' + receipt.id] : []),
            loaded.data.message
          ]
        }
      ]);
    } catch {
      await view.pending();
    }
  });
}
