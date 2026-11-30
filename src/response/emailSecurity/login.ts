import { commandText } from '@src/utils/commandPrefix';
import { parseBackendLoginWindow, type BackendLoginWindow } from '@src/api/bot/account';
import { createOnlineUrl } from '@src/utils/onlineUrl';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { buildBubble } from '@src/response/presentation';
import { getCommandErrorMessage } from '@src/utils/commandError';
import { Format, onResponse, useEvent } from 'alemonjs';
import { selects } from '@src/response/config';
import { useMessage } from '@src/utils/useMessage';
import { FormatGui, createQuoteMarkdown } from '@src/utils/messageHelper';
type LoginWindowResult = { code: 'OK'; data: BackendLoginWindow } | { code: 'ERROR' | 'PASSWORD_NOT_SET'; message: string };

export function createLoginReply(result: LoginWindowResult, isPrivate: boolean, bid: string) {
  if (result.code === 'OK') {
    if (!isPrivate) {
      return createLoginReply({ code: 'ERROR', message: '请私聊机器人发送 /登录。' }, isPrivate, bid);
    }
    const url = createOnlineUrl('/login');

    url.searchParams.set('server', url.searchParams.get('server') ?? 'official');
    url.hash = new URLSearchParams({ UID: String(result.data.playerId), temporaryPassword: result.data.temporaryPassword }).toString();

    return buildBubble({
      isPrivate,
      bid,
      title: '网页登录',
      sections: [
        {
          title: '角色',
          id: result.data.playerId,
          lines: ['状态：打开网页后自动填入 UID 和临时密码', `有效期：${result.data.expiresIn / 60} 分钟`]
        }
      ],
      keyboard: [{ label: '打开登录页', command: url.toString(), type: 'link' }]
    });
  }
  const md = Format.createMarkdown().addBlockquote(createQuoteMarkdown(result.message.split('\n')));
  const reply = FormatGui({ isPrivate, bid, title: '网页登录', content: md });

  if (result.code === 'PASSWORD_NOT_SET') {
    const buttons = Format.createButtonGroup();

    buttons.addButton('设置密码', commandText('设置密码 '), { type: 'command' });
    reply.format.addButtonGroup(buttons);
  }

  return reply;
}

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const isPrivate = e.isPrivate ?? false;
  const [, parentNext] = useEvent();

  try {
    const response = await runRobotBusiness(
      e,
      'account.login',
      { private: isPrivate, standalone: true },
      (data, uid) => parseBackendLoginWindow(data, uid, undefined, true),
      parentNext,
      async reply => {
        if (!isPrivate) {
          await message.send(FormatGui({ isPrivate, bid: e.UserId, title: '账号安全', content: Format.createMarkdown().addText(reply.text), bar: false }));

          return;
        }
        const code = reply.buttons.some(button => button.command === '/设置密码 ') ? 'PASSWORD_NOT_SET' : 'ERROR';

        await message.send(createLoginReply({ code, message: reply.text }, isPrivate, e.UserId));
      }
    );

    if (response.handled) {
      return;
    }
    await message.send(createLoginReply({ code: 'OK', data: response.data }, isPrivate, e.UserId));
  } catch (error) {
    if (!isPrivate) {
      await message.send(
        FormatGui({
          isPrivate,
          bid: e.UserId,
          title: '账号安全',
          content: Format.createMarkdown().addText('安全中心及账号安全操作仅限私聊，请私聊机器人发送指令。'),
          bar: false
        })
      );
    } else {
      await message.send(createLoginReply({ code: 'ERROR', message: getCommandErrorMessage(error) }, isPrivate, e.UserId));
    }
  }
});
