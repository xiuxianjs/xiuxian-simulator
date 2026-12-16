import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseEmailClaimAll } from '@src/api/bot/email-actions-robot-query';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();
  const loaded = await runRobotBusiness(
    e,
    'emails.claim-all',
    {},
    parseEmailClaimAll,
    next,
    adviceRenderer(async reply => {
      await sendMiddlewareReply(e, { ...reply, title: '一键领取邮件' });
    })
  ).catch(async () => {
    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '邮件 · 领取结果待核对',
        status: 'warn',
        sections: [{ lines: ['状态：领取结果未获完整确认，请查看邮件中的附件状态。'] }],
        footer: [{ label: '查看邮件', command: '/我的邮件' }]
      })
    );

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const { claimed, skipped } = loaded.data;
  const status = claimed > 0 ? (skipped > 0 ? '部分领取' : '本次全部领取') : skipped > 0 ? '领取结果待核对' : '暂无可领取附件';
  const sections: BubbleSection[] = [{ lines: [`状态：${status}`] }];

  if (claimed > 0) {
    sections.push({ lines: [`奖励：成功领取 ${claimed} 封邮件的附件`], actions: [{ label: '储物袋', command: '/储物袋' }] });
  }
  if (skipped > 0) {
    sections.push({
      lines:
        claimed > 0
          ? [`待核对邮件：${skipped} 封未确认领取，请在邮件列表查看附件状态。`, '已领取的附件不会因其他邮件失败而回滚。']
          : ['状态：本次回执未确认有新附件到账，请查看邮件中的附件状态。']
    });
  }
  await message.send(
    buildBubble({
      isPrivate,
      bid,
      title: '一键领取邮件',
      status: skipped > 0 ? 'warn' : claimed > 0 ? 'done' : 'none',
      sections,
      footer: [{ label: skipped > 0 ? '查看邮件' : '返回邮件列表', command: '/我的邮件' }]
    })
  );
});
