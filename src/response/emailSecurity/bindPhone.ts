import { onResponse, useEvent } from 'alemonjs';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';

function bindingResult(data: unknown, uid: number) {
  const value = data as { uid?: number; server?: string; result?: string };

  if (value?.uid !== uid || (value.server !== 'official' && value.server !== 'channel') || (value.result !== 'sent' && value.result !== 'bound')) {
    throw new Error('绑定响应无效');
  }

  return { uid, name: value.server === 'official' ? '官服' : '世界服', sent: value.result === 'sent' };
}

export default onResponse(selects, async e => {
  const value = e.MessageText?.trim().match(/绑定手机\s*([0-9]+)$/)?.[1] ?? '';
  e.MessageText = '/绑定手机';
  const [message] = useMessage();
  const [, parentNext] = useEvent();
  const isPrivate = isPrivateEvent(e) && e.Target?.scope !== 'group';
  const base = { isPrivate, bid: e.UserId, title: '绑定手机' };
  const feedback = async (text: string) => {
    await message.send(buildBubble({ ...base, sections: [{ title: '账号安全', lines: [text] }] }));
  };

  if (!isPrivate) {
    await feedback('请私聊机器人发送 /绑定手机 手机号，不要在群内发送手机号或验证码。');

    return;
  }

  if (!/^(?:1[3-9]\d{9}|\d{6})$/.test(value)) {
    await feedback('发送 /绑定手机 手机号。首次绑定将通过短信验证，未注册的手机号会创建修仙通行证。');

    return;
  }

  try {
    const response = await runRobotBusiness(
      e,
      'account.bind-phone',
      { private: true, value },
      bindingResult,
      parentNext,
      reply => feedback(reply.text),
      undefined,
      undefined,
      false
    );

    if (response.handled) {
      return;
    }
    const { uid, name, sent } = response.data;
    const lines = sent
      ? ['验证码已发送，5 分钟内有效。', '请发送 /绑定手机 六位验证码', '验证通过后将绑定此角色，未注册的手机号会创建修仙通行证。']
      : ['手机号绑定成功。'];

    await message.send(
      buildBubble({
        ...base,
        sections: [{ title: name, id: uid, lines }],
        keyboard: sent
          ? []
          : [
              { label: '管理密码', command: '/设置密码' },
              { label: '安全中心', command: '/安全中心' }
            ]
      })
    );
  } catch {
    await feedback('暂时无法核验，请稍后重试。');
  }
});
