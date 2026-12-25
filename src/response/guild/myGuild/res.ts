import { checkEncounterAfterPanel } from '@src/response/onlineEncounter/afterPanel';
import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseGuildHome } from '@src/api/bot/guild-home-query';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { buildBubble, section } from '@src/response/presentation';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { Format, onResponse, useEvent } from 'alemonjs';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { buildGuildHomePage, type GuildHomeSection } from './view';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const frame = { isPrivate: isPrivateEvent(e), bid: e.UserId, title: '我的宗门' };
  const match = (e.MessageText ?? '').trim().match(/^[!！/#＃]?(?:我的宗门|查看势力)(?:\s+(活动|资料|管理))?$/);
  const current = '/我的宗门' + (match?.[1] ? ' ' + match[1] : '');
  const directory = { label: '宗门列表', command: '/宗门列表' };
  const returnHome = { label: '返回资料', command: '/我的资料' };
  const renderFailure = async (reply: RobotMiddlewareReply) => {
    const locked = /需达到.+后开放/.test(reply.text);
    const md = Format.createMarkdown().addBlockquote(section({ lines: [locked ? '状态：宗门尚未开放。' : '状态：宗门信息加载失败。', reply.text] }));

    if (reply.quote && reply.quote !== reply.text) {
      md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareBlocks(md, reply.blocks);
    appendMiddlewareAdvice(md, reply.advice);
    const actions = reply.buttons.filter(button => button.command !== returnHome.command);

    if (locked) {
      actions.push({ label: '查看境界', command: '/我的境界' });
    } else {
      actions.push({ label: '重试', command: current });
    }
    await message.send(FormatGui({ ...frame, content: md, footer: [[...new Map(actions.map(button => [button.command, button])).values()], [returnHome]] }));
  };

  try {
    const loaded = await runRobotBusiness(e, 'guild.home', {}, parseGuildHome, next, adviceRenderer(renderFailure), undefined, async error => {
      const reason = getCommandBusinessErrorMessage(error);

      if (reason === undefined) {
        return false;
      }
      await renderFailure({ title: frame.title, heading: '', text: reason, buttons: [], advice: [] });

      return true;
    });

    if (loaded.handled) {
      return;
    }
    const data = loaded.data;

    if (!data.hasGuild) {
      await message.send(
        buildBubble({
          ...frame,
          sections: [
            {
              lines: [
                '状态：尚未加入宗门。',
                data.access.canCreateOrApplyGuild ? '说明：选择宗门并提交入宗申请，等待宗门审核。' : '说明：宗门功能尚未达到开放条件，可查看境界。'
              ]
            }
          ],
          footer: [
            [directory, { label: '我的申请', command: '/我的申请' }, ...(data.access.canCreateGuild ? [{ label: '创建宗门', command: '/创建宗门' }] : [])],
            [...(data.access.canCreateOrApplyGuild ? [] : [{ label: '查看境界', command: '/我的境界' }]), returnHome]
          ]
        })
      );

      return;
    }
    if (!data.membership || !data.guild) {
      await renderFailure({ title: frame.title, heading: '', text: '获取宗门信息失败', buttons: [], advice: [] });

      return;
    }
    const page = buildGuildHomePage(data, match?.[1] as GuildHomeSection | undefined);

    await checkEncounterAfterPanel(e, 'guild', message, message.send(FormatGui({ ...frame, ...page })));
  } catch {
    await renderFailure({ title: frame.title, heading: '', text: '获取宗门信息失败，请稍后重试', buttons: [], advice: [] });
  }
});
