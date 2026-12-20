import { onResponse, useEvent } from 'alemonjs';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';

function passwordResult(raw: unknown, uid: number) {
  const data = raw as { uid: number; result: string; ticket?: string; configured?: boolean };
  if (data?.uid !== uid) throw new Error('角色不匹配');
  if (data.result === 'phone_required') return null;
  if (data.result !== 'password' || !data.ticket || !/^[A-Za-z0-9_-]{43}$/.test(data.ticket)) throw new Error('链接无效');
  return { ticket: data.ticket, configured: data.configured === true };
}

export default onResponse(selects, async e => {
  e.MessageText = '/设置密码';
  const [message] = useMessage();
  const [, parentNext] = useEvent();
  const isPrivate = isPrivateEvent(e) && e.Target?.scope !== 'group';
  const base = { isPrivate, bid: e.UserId, title: '设置密码' };
  const footer = [{ label: '返回安全中心', command: '/安全中心' }];
  const feedback = async (text: string) => {
    await message.send(buildBubble({ ...base, bar: false, sections: [{ lines: [text] }], footer: isPrivate ? footer : [] }));
  };

  if (!isPrivate) return feedback('请私聊机器人发送 /设置密码，不要发送密码。');
  try {
    const response = await runRobotBusiness(
      e,
      'account.set-password',
      { private: true },
      passwordResult,
      parentNext,
      () => feedback('暂时无法获取设置链接，请稍后重试。'),
      undefined,
      undefined,
      false
    );
    if (response.handled) return;
    const data = response.data;
    if (!data) {
      await message.send(
        buildBubble({
          ...base,
          sections: [{ lines: ['当前角色还没有绑定手机号。绑定后可设置固定密码。'] }],
          keyboard: [{ label: '绑定手机', command: '/绑定手机 ', autoEnter: false }],
          footer
        })
      );
      return;
    }
    const label = data.configured ? '修改密码' : '设置密码';
    await message.send(
      buildBubble({
        ...base,
        title: label,
        sections: [
          {
            lines: [
              data.configured ? '已设置固定密码，可直接登录。' : '请验证手机号并设置密码。',
              '该密码用于此账号的所有应用。链接 10 分钟内有效，请勿转发或在聊天中发送密码。'
            ]
          }
        ],
        keyboard: [{ label, type: 'link', command: 'https://xiuxian-simulator-auth.alemonjs.com/phone-password#ticket=' + data.ticket }],
        footer
      })
    );
  } catch {
    await feedback('暂时无法获取设置链接，请稍后重试。');
  }
});
