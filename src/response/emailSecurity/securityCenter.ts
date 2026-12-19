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

  const privateOnly = () => message.send(
      buildBubble({
        ...frame,
        bar: false,
        sections: [{ lines: ['状态：安全中心及账号安全操作仅限私聊。', '说明：请私聊机器人发送 /安全中心。'] }]
      })
    );
  const unavailable = () => message.send(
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
          lines: ['状态：账号已识别', `固定密码：${result.hasPassword ? '已设置' : '未设置'}`]
        },
        {
          title: '网页登录',
          lines: [
            '说明：生成专属临时登录链接，可直接进入网页。',
            '有效期：30 分钟',
            ...(result.hasPassword ? ['方式：也可在网页登录页使用 UID 和固定密码。'] : [])
          ],
          actions: [{ label: '临时登录', command: '/登录', autoEnter: false }]
        },
        {
          title: '密码管理',
          lines: [result.hasPassword ? '说明：可修改现有固定密码。' : '说明：可设置固定密码，之后使用 UID 和密码登录。', '限制：请在私聊设置，妥善保管密码。'],
          actions: [{ label: result.hasPassword ? '修改密码' : '设置密码', command: '/设置密码 ', autoEnter: false }]
        }
      ],
      footer: [back]
    })
  );
});
