import { parseRobotSecurityCenter } from '@src/api/bot/security-center';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { useMessage } from '@src/utils/useMessage';
/**
 * 我的安全中心指令
 * 显示用户ID、账号状态和网页登录入口
 */
import { selects } from '@src/response/config';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

import type { GuiButton } from '@src/utils/messageHelper';
import { FormatGui } from '@src/utils/messageHelper';
import { buildBubble } from '@src/response/presentation';

/**
 * 我的安全中心指令处理器
 * 指令格式：/我的安全中心
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const isPrivate = e.isPrivate ?? false;

  const bid = e?.UserId;

  const [, parentNext] = useEvent();

  const securityFooter: GuiButton[] = [
    { label: '临时登录', command: '/登录' },
    { label: '设置密码', command: '/设置密码 ' }
  ];

  const notFound = async () => {
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '安全中心',
        header: [{ label: '返回', command: '/更多' }],
        content: Format.createMarkdown().addText('用户信息未找到，请先注册账号'),
        footer: securityFooter
      })
    );
  };

  try {
    const response = await runRobotBusiness(
      e,
      'account.security-center',
      { private: isPrivate, profileVersion: 2 },
      parseRobotSecurityCenter,
      parentNext,
      async reply => {
        if (!isPrivate) {
          await message.send(FormatGui({ isPrivate, bid, title: '账号安全', content: Format.createMarkdown().addText(reply.text), bar: false }));
        } else {
          await notFound();
        }
      }
    );

    if (response.handled) {
      return;
    }
    const result = response.data;

    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '安全中心',
        sections: [
          {
            title: result.name,
            id: result.id,
            lines: [`状态：固定密码${result.hasPassword ? '已设置' : '未设置'}`, '说明：可用 UID + 固定密码，或 UID + 临时密码', '有效期：临时登录链接 30 分钟']
          }
        ],
        footer: securityFooter
      })
    );
  } catch (error) {
    logger.error('[安全中心] 错误:', error);
    if (!isPrivate) {
      await message.send(
        FormatGui({
          isPrivate,
          bid,
          title: '账号安全',
          content: Format.createMarkdown().addText('安全中心及账号安全操作仅限私聊，请私聊机器人发送指令。'),
          bar: false
        })
      );
    } else {
      await notFound();
    }
  }
});
