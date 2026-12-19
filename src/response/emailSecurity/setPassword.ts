import { parseBackendPasswordResult } from '@src/api/bot/account';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { useMessage } from '@src/utils/useMessage';
import { selects } from '@src/response/config';
import { resultBubble, type BubbleAction, type BubbleStatus } from '@src/response/presentation';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, parentNext] = useEvent();
  const bid = e.UserId;
  const isPrivate = isPrivateEvent(e);
  const sendReceipt = (status: BubbleStatus, lines: string[], actions?: BubbleAction[]) => message.send(
      resultBubble({
        isPrivate,
        bid,
        title: isPrivate ? '设置密码' : '账号安全',
        bar: isPrivate ? undefined : false,
        status,
        lines,
        actions: isPrivate ? actions : undefined,
        footer: isPrivate ? [{ label: '返回安全中心', command: '/安全中心' }] : undefined
      })
    );
  const privateOnly = () => sendReceipt('none', ['状态：安全中心及账号安全操作仅限私聊，请私聊机器人发送指令。']);
  const pending = () => sendReceipt('warn', ['状态：密码设置结果待核对。', '说明：请返回安全中心查看密码状态，确认后再决定是否修改。']);
  let response;

  try {
    response = await runRobotBusiness(
      e,
      'account.set-password',
      { input: e.MessageText, private: isPrivate },
      (value, uid) => {
        const data = parseBackendPasswordResult(value);

        if (data.playerId !== uid || data.bid !== bid) {
          throw new Error('设置密码响应身份不一致');
        }

        return { bid: data.bid, uid: data.playerId };
      },
      parentNext,
      async reply => {
        if (!isPrivate) {
          await privateOnly();

          return;
        }
        if (/^请输入密码，格式：\/设置密码 \[密码\]\n密码至少\d+位$/.test(reply.text) || /^密码至少\d+位，请重新输入$/.test(reply.text)) {
          await sendReceipt(
            'fail',
            ['状态：密码设置未完成。', ...reply.text.split('\n')],
            [{ label: '重新输入密码', command: '/设置密码 ', autoEnter: false }]
          );
        } else {
          await pending();
        }
      }
    );
  } catch {
    if (isPrivate) {
      await pending();
    } else {
      await privateOnly();
    }

    return;
  }
  if (response.handled) {
    return;
  }
  if (!isPrivate) {
    await privateOnly();

    return;
  }
  await sendReceipt(
    'done',
    ['状态：密码设置成功！', `游戏ID：${response.data.uid}`, '固定密码：已设置', '说明：可使用 UID 和固定密码登录网页，请妥善保管密码。'],
    [{ label: '网页登录', command: '/登录', autoEnter: false }]
  );
});
