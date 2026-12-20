import { parseRobotSecurityCenter } from '@src/api/bot/security-center';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { useMessage } from '@src/utils/useMessage';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { logger, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, parentNext] = useEvent();
  const isPrivate = isPrivateEvent(e);
  const frame = { isPrivate, bid: e.UserId, title: '安全中心' };
  const back = { label: '返回更多', command: '/更多' };

  const privateOnly = () =>
    message.send(
      buildBubble({
        ...frame,
        bar: false,
        sections: [{ lines: ['状态：安全中心及账号安全操作仅限私聊。', '说明：请私聊机器人发送 /安全中心。'] }]
      })
    );
  const unavailable = () =>
    message.send(
      buildBubble({
        ...frame,
        status: 'warn',
        sections: [
          {
            lines: ['状态：账号资料暂时无法读取。', '说明：请重新查看安全中心，确认当前账号状态。'],
            actions: [{ label: '重新查看', command: '/安全中心', autoEnter: false }]
          }
        ],
        footer: [back]
      })
    );

  let response;

  try {
    response = await runRobotBusiness(
      e,
      'account.security-center',
      { private: isPrivate, profileVersion: 2 },
      parseRobotSecurityCenter,
      parentNext,
      async () => {
        if (isPrivate) {
          await unavailable();
        } else {
          await privateOnly();
        }
      }
    );
  } catch (error) {
    logger.error('[安全中心] 查询失败', error);
    if (isPrivate) {
      await unavailable();
    } else {
      await privateOnly();
    }

    return;
  }
  if (response.handled) {
    return;
  }
  if (!isPrivate) {
    // Never render account facts in a group, including an unexpected success receipt.
    await privateOnly();

    return;
  }

  const result = response.data;

  await message.send(
    buildBubble({
      ...frame,
      sections: [
        {
          title: result.name,
          id: result.id,
          lines: ['状态：账号已识别']
        },
        {
          title: '网页登录',
          lines: ['私聊 /登录 可直接进入官网或网页版，无需绑定手机。'],
          actions: [{ label: '临时登录', command: '/登录' }]
        },
        {
          title: '密码管理',
          lines: ['绑定手机后可用手机号和钥匙泡密码登录，登录后选择服务器。', '请勿在聊天中发送密码。'],
          actions: [
            { label: '绑定手机', command: '/绑定手机 ', autoEnter: false },
            { label: '管理密码', command: '/设置密码' }
          ]
        }
      ],
      footer: [back]
    })
  );
});
