import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildList } from '@src/api/bot/guild-directory-robot-query';
import { selects } from '@src/response/config';
import { listBubble, section } from '@src/response/presentation';
import { FormatGui } from '@src/utils/messageHelper';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { Format, onResponse, useEvent } from 'alemonjs';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const frame = { isPrivate: isPrivateEvent(e), bid: e.UserId, title: '宗门列表' };
  const match = (e.MessageText ?? '').trim().match(/^[!！/#＃]?宗门列表(?:\s+(\d+))?$/);
  let page = match?.[1] ? parseInt(match[1], 10) : 1;

  if (page < 1 || !Number.isInteger(page)) {
    page = 1;
  }
  const back = { label: '返回我的宗门', command: '/我的宗门' };
  const refresh = (current: number, failed = false) => ({
    label: failed ? '重试' : '刷新',
    command: '/宗门列表 ' + (Number.isSafeInteger(current) && current > 0 ? current : 1)
  });
  const renderFailure = async (reply: RobotMiddlewareReply) => {
    const locked = /需达到.+后开放/.test(reply.text);
    const md = Format.createMarkdown().addBlockquote(section({ lines: [locked ? '状态：宗门列表尚未开放。' : '状态：宗门列表加载失败。', reply.text] }));

    if (reply.quote && reply.quote !== reply.text) {
      md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareBlocks(md, reply.blocks);
    appendMiddlewareAdvice(md, reply.advice);
    const actions = reply.buttons.filter(button => button.command !== back.command);

    actions.push(locked ? { label: '查看境界', command: '/我的境界' } : refresh(page, true));
    await message.send(FormatGui({ ...frame, content: md, footer: [[...new Map(actions.map(button => [button.command, button])).values()], [back]] }));
  };
  const failed = () => renderFailure({ title: frame.title, heading: '', text: '获取宗门列表失败，请稍后重试', buttons: [], advice: [] });

  try {
    const loaded = await runRobotBusiness(e, 'guild.list', { page }, parseRobotGuildList, next, adviceRenderer(renderFailure), undefined, async error => {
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
    const { result, canCreateOrApplyGuild, redirected } = loaded.data;

    if (!result) {
      await failed();

      return;
    }
    const items = result.guilds.map(guild => ({
      title: guild.name,
      id: guild.id,
      lines: [
        '等级：' + (guild.levelName ?? '暂无') + ' · 人数：' + guild.memberCount,
        '入宗要求：' + (guild.minRealmName ? guild.minRealmName + '及以上' : '无额外境界要求'),
        '称号：' + (guild.titles.length ? guild.titles.join('、') : '无'),
        ...(guild.intro.trim() ? [guild.intro] : [])
      ],
      actions: canCreateOrApplyGuild ? [{ label: '申请入宗', command: '/加入宗门 ' + guild.id }] : []
    }));

    await message.send(
      listBubble({
        ...frame,
        items: [
          {
            lines: [
              result.total === 0 ? '状态：当前还没有任何宗门创建。' : '状态：当前有 ' + result.total + ' 个宗门。',
              ...(redirected ? ['页码超出范围，已自动跳转到最后一页（第 ' + result.currentPage + ' 页）'] : []),
              ...(canCreateOrApplyGuild ? [result.total > 0 ? '说明：提交申请后由宗门审核。' : '说明：可通过创建宗门建立新宗门。'] : [])
            ]
          },
          ...items
        ],
        nav: result.totalPages > 1 ? { current: result.currentPage, total: result.totalPages, count: result.total, command: '/宗门列表 {page}' } : undefined,
        footer: [
          [
            ...(canCreateOrApplyGuild ? [{ label: '创建宗门', command: '/创建宗门' }] : []),
            { label: '我的申请', command: '/我的申请' },
            refresh(result.currentPage)
          ],
          [back]
        ]
      })
    );
  } catch {
    await failed();
  }
});
