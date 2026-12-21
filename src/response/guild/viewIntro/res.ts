import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildContent } from '@src/api/bot/guild-content-robot-query';
import { selects } from '@src/response/config';
import { buildBubble, section } from '@src/response/presentation';
import { FormatGui } from '@src/utils/messageHelper';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { Format, onResponse, useEvent } from 'alemonjs';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const frame = { title: '宗门简介', isPrivate: isPrivateEvent(e), bid: e.UserId };
  const back = { label: '返回我的宗门', command: '/我的宗门' };
  const renderFailure = async (reply: RobotMiddlewareReply) => {
    const md = Format.createMarkdown().addBlockquote(
      section({ lines: [/尚未加入宗门|未加入宗门|没有宗门/.test(reply.text) ? '状态：尚未加入宗门。' : '状态：宗门简介加载失败。', reply.text] })
    );

    if (reply.quote && reply.quote !== reply.text) {
      md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareBlocks(md, reply.blocks);
    appendMiddlewareAdvice(md, reply.advice);
    await message.send(FormatGui({ ...frame, content: md, footer: [reply.buttons.filter(button => button.command !== back.command), [back]] }));
  };

  try {
    const loaded = await runRobotBusiness(e, 'guild.intro', {}, parseRobotGuildContent, next, adviceRenderer(renderFailure), undefined, async error => {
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

    await message.send(
      buildBubble({
        ...frame,
        sections: [
          {
            title: data.guildName || '宗门',
            lines: [data.intro?.trim() ? '状态：已发布简介。' : '状态：暂无宗门简介。', ...(data.intro?.trim() ? [data.intro] : [])]
          }
        ],
        footer: [[back]]
      })
    );
  } catch {
    await renderFailure({ title: frame.title, heading: '', text: '查询简介失败，请稍后重试', buttons: [], advice: [] });
  }
});
