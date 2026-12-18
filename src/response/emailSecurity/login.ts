import { commandText } from '@src/utils/commandPrefix';
import { parseBackendLoginWindow, type BackendLoginWindow } from '@src/api/bot/account';
import { createOnlineUrl } from '@src/utils/onlineUrl';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { buildBubble } from '@src/response/presentation';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { Format, onResponse, useEvent } from 'alemonjs';
import { selects } from '@src/response/config';
import { useMessage } from '@src/utils/useMessage';
type LoginWindowResult = { code: 'OK'; data: BackendLoginWindow } | { code: 'ERROR' | 'PASSWORD_NOT_SET'; message: string };

export function createLoginReply(result: LoginWindowResult, isPrivate: boolean, bid: string) {
  if (!isPrivate) {
    return buildBubble({
      isPrivate,
      bid,
      title: '账号安全',
      bar: false,
      sections: [{ lines: ['状态：安全中心及账号安全操作仅限私聊，请私聊机器人发送指令。'] }]
    });
  }
  const back = { label: '返回安全中心', command: '/安全中心' };

  if (result.code === 'OK') {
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
          lines: ['状态：临时登录链接已生成。', `有效期：${result.data.expiresIn / 60} 分钟`, '说明：打开网页后自动填入 UID 和临时密码。请勿转发链接。']
        }
      ],
      keyboard: [{ label: '打开登录页', command: url.toString(), type: 'link' }],
      footer: [back]
    });
  }
  const reply = buildBubble({
    isPrivate,
    bid,
    title: '网页登录',
    status: 'fail',
    sections: [{ lines: ['状态：登录链接暂未生成。', ...result.message.split('\n')] }],
    footer: [back]
  });

  if (result.code === 'PASSWORD_NOT_SET') {
    const buttons = Format.createButtonGroup();

    buttons.addButton('设置密码', commandText('设置密码 '), { type: 'command' });
    reply.format.addButtonGroup(buttons);
  }

  return reply;
}

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const isPrivate = isPrivateEvent(e);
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
          await message.send(createLoginReply({ code: 'ERROR', message: '' }, false, e.UserId));

          return;
        }
        const code = reply.text === '请先设置固定密码。' ? 'PASSWORD_NOT_SET' : 'ERROR';
        const text = code === 'PASSWORD_NOT_SET' || reply.text === '请稍后再试，签发间隔为 60 秒。' ? reply.text : '服务暂时不可用，请稍后再试。';

        await message.send(createLoginReply({ code, message: text }, isPrivate, e.UserId));
      }
    );

    if (response.handled) {
      return;
    }
    await message.send(createLoginReply({ code: 'OK', data: response.data }, isPrivate, e.UserId));
  } catch {
    await message.send(createLoginReply({ code: 'ERROR', message: '登录入口暂时无法读取，请稍后返回安全中心查看。' }, isPrivate, e.UserId));
  }
});
