import { isPrivateEvent } from '@src/utils/privateEvent';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { giftCodeRecoveryTips } from '@src/response/giftCodeRecovery';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGiftHub } from '@src/api/bot/gift-code-robot-query';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { giftBack, giftInput, giftMail, giftRequirements } from './view';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const frame = { isPrivate: isPrivateEvent(e), bid: e.UserId, title: '兑换码' };
  const failure = async (reason = '兑换码入口加载失败，请稍后再试') => {
    const content = Format.createMarkdown().addText(`状态：${reason}`);

    appendMiddlewareAdvice(content, giftCodeRecoveryTips('gift-codes.hub', reason));
    await message.send(FormatGui({ ...frame, content, footer: [[{ label: '重试', command: '/兑换码' }], [giftBack]] }));
  };

  let pending: boolean | undefined;

  try {
    const loaded = await runRobotBusiness(
      e,
      'gift-codes.hub',
      {},
      parseRobotGiftHub,
      next,
      adviceRenderer(async reply => {
        await failure(reply.text === '入口暂不可用' ? reply.text : undefined);
      }),
      undefined,
      async error => {
        const reason = getCommandBusinessErrorMessage(error);

        if (reason === undefined) {
          return false;
        }
        await failure(reason === '入口暂不可用' ? reason : undefined);

        return true;
      }
    );

    if (loaded.handled) {
      return;
    }
    pending = loaded.data.hasPendingRewards;
  } catch {
    await failure();

    return;
  }
  await message.send(
    buildBubble({
      ...frame,
      sections: [
        { lines: ['状态：请选择兑换方式。', ...giftRequirements], actions: [giftInput] },
        {
          title: '邀请奖励',
          lines: [pending === undefined ? '请到我的邀请核对奖励进度' : pending ? '有奖励可领，包含所有达标好友' : '暂无可领取的邀请奖励'],
          actions: pending ? [{ label: '一键领取邀请奖励', command: '/领取邀请奖励' }] : [{ label: '我的邀请', command: '/我的邀请' }]
        },
        { title: '公测预约', lines: ['说明：公测预约登记与查看。'] }
      ],
      footer: [[giftMail], [giftBack]]
    })
  );
});
