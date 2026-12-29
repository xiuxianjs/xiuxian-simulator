import { rewardTierLine } from '@src/response/presentation/format';
import { displayCurrencyText } from '@src/constants/currency';
import { useMessage } from '@src/utils/useMessage';
import { parseBackendWorldMilestoneView } from '@src/api/bot/world-milestone-queries';
import { parseBackendWorldMilestoneClaim } from '@src/api/bot/world-milestone-actions';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

/**
 * 世界里程碑指令
 * 查看全服充值人数里程碑和领取奖励
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, parentNext] = useEvent();

  const isClaimRequest = e.MessageText.trim().includes('领取');
  const showAll = e.MessageText.includes('全部');
  const refresh = { label: '刷新', command: showAll ? '/里程碑 全部' : '/里程碑', autoEnter: false };
  const back = [
    { label: '返回权益', command: '/我的权益', autoEnter: false },
    { label: '返回充值', command: '/充值', autoEnter: false }
  ];
  const frame = { isPrivate, bid, title: '世界充值里程碑' };
  const feedback = async (reply: { text: string }) => {
    const reason = reply.text.split('\n\n')[0];
    const unknown = /操作失败|暂时不可用|响应不完整|超时|待核对/.test(reason);
    const status = unknown
      ? isClaimRequest
        ? '结果待核对'
        : '加载失败'
      : reason.includes('已领取')
        ? '已领取'
        : reason.includes('未达条件')
          ? '未达条件'
          : reason.includes('暂无可领取')
            ? '暂无可领'
            : '暂不可用';
    const detail = unknown && isClaimRequest ? '请刷新里程碑核对领取状态，避免重复提交。' : reason;

    await message.send(
      FormatGui({
        ...frame,
        content: Format.createMarkdown()
          .addText('状态：' + status)
          .addNewline()
          .addText(detail),
        footer: [[refresh], back]
      })
    );
  };

  try {
    const response = isClaimRequest
      ? await runRobotBusiness(
          e,
          'world-milestones.claim-all',
          {},
          value => ({ code: 'CLAIM_SUCCESS' as const, ...parseBackendWorldMilestoneClaim(value) }),
          parentNext,
          feedback
        )
      : await runRobotBusiness(e, 'world-milestones.view', {}, parseBackendWorldMilestoneView, parentNext, feedback);

    if (response.handled) {
      return;
    }
    const result = response.data;

    switch (result.code) {
      case 'EMPTY': {
        const md = Format.createMarkdown();

        md.addText('状态：暂无里程碑配置');

        await message.send(FormatGui({ ...frame, content: md, footer: [[refresh], back] }));

        return;
      }
      case 'CLAIM_SUCCESS': {
        const md = Format.createMarkdown();

        if (!result.issued.length) {
          throw new Error('里程碑到账明细缺失');
        }
        md.addText(`结果：成功领取 ${result.count} 个里程碑奖励`).addNewline();
        for (const reward of result.issued) {
          md.addBlockquote(createQuoteMarkdown([`${displayCurrencyText(reward.name) || '物品'} ×${reward.amount}`]));
        }
        await message.send(
          FormatGui({
            ...frame,
            content: md,
            footer: [
              [
                { ...refresh, label: '最新进度' },
                { label: '储物袋', command: '/储物袋', autoEnter: false }
              ],
              back
            ]
          })
        );

        return;
      }
      case 'VIEW': {
        const md = Format.createMarkdown();

        const count = result.unclaimedCount;

        md.addText(count > 0 ? `状态：待领取 ${count} 档` : '状态：暂无可领奖励').addNewline();
        md.addText(`全服累计充值人数：${result.worldCountText} 人`).addNewline();
        if (result.nextMilestoneCount !== null) {
          md.addText(`下一档：${result.nextMilestoneCount} 人 · 还差 ${result.nextMilestoneGapText} 人`).addNewline();
        } else {
          md.addText('进度：全部里程碑已解锁').addNewline();
        }
        const visible = showAll
          ? result.milestones
          : result.milestones.filter(milestone => milestone.status === 'claimable' || milestone.milestoneCount === result.nextMilestoneCount);

        for (const milestone of visible) {
          const rewards = milestone.rewardText.replace(/x(\d+)(?= \+ |$)/g, ' ×$1').replaceAll(' + ', '、');

          md.addText(rewardTierLine(milestone.status, `${milestone.milestoneCount}人`, rewards)).addNewline();
        }

        const actions = [
          ...(count > 0 ? [{ label: '领取全部', command: '/里程碑 领取', autoEnter: false }] : []),
          { label: showAll ? '待领与下一档' : '全部档位', command: showAll ? '/里程碑' : '/里程碑 全部', autoEnter: false },
          refresh
        ];

        await message.send(FormatGui({ ...frame, content: md, footer: [actions, back] }));
      }
    }
  } catch (error) {
    logger.error('里程碑处理失败:', error);
    await feedback({ text: '操作失败，请稍后再试。' });
  }
});
