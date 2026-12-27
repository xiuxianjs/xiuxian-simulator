import { useMessage } from '@src/utils/useMessage';
import { parseBackendWeeklyRebate } from '@src/api/bot/weekly-rebate-queries';
import { WEEKLY_CUMULATIVE_MODE, type CumulativeWeeklyRebateQueryData } from '@src/api/schemas/weekly-rebate-query';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { createQuoteMarkdown, FormatGui, type GuiFooter } from '@src/utils/messageHelper';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

const packNavigation = [
  { label: '日礼包', command: '/充值 日礼包', autoEnter: false },
  { label: '周礼包', command: '/充值 周礼包', autoEnter: false },
  { label: '月礼包', command: '/充值 月礼包', autoEnter: false }
];

function cumulativeView(data: CumulativeWeeklyRebateQueryData, showAll: boolean) {
  const md = Format.createMarkdown();

  md.addText(`本周截止：${data.deadlineText}`).addNewline();
  md.addText(`本周累充：${data.weekRechargeText}元`).addNewline();
  if (!data.eligible) {
    md.addText(`账号需满${data.minAccountDays}天才能参与周周返利（当前${data.daysSinceRegistration}天）`).addNewline();
  }
  const claimableTiers = data.rewards.filter(tier => data.eligible && tier.configured && !tier.claimed && tier.canClaim);
  const nextTier = data.rewards.find(tier => tier.configured && !tier.claimed && tier.remainingAmount > 0);
  const visibleTiers = showAll ? data.rewards : data.rewards.filter(tier => claimableTiers.includes(tier) || tier === nextTier);

  if (claimableTiers.length) {
    md.addText(`待领取：${claimableTiers.map(tier => tier.label).join('、')}`).addNewline();
  }
  for (const tier of visibleTiers) {
    const claimable = claimableTiers.includes(tier);
    const status = tier.claimed ? '已领取' : !tier.configured ? '奖励待配置' : claimable ? '可领取' : tier.statusTag;
    const card = Format.createMarkdown().addBold(tier.label).addNewline().addText(`状态：${status}`).addNewline();

    card.addText(`奖励：${tier.configured ? tier.rewardText : '奖励待配置'}`);
    if (!tier.claimed && tier.remainingAmount > 0) {
      card.addNewline().addText(`距本档还差：${tier.remainingText}元`);
    }
    md.addBlockquote(card);
  }
  const loop = data.loop;
  const loopCard = Format.createMarkdown().addBold('循环返利').addNewline();

  loopCard.addText(`状态：${loop.statusTag}`).addNewline();
  loopCard.addText(`累计可得：${loop.totalCount}次 · 已领：${loop.claimedCount}次 · 当前可领：${loop.claimableCount}次`).addNewline();
  loopCard.addText(`奖励：${loop.configured ? loop.rewardText : '奖励待配置'}`);
  md.addBlockquote(loopCard);
  md.addText('648元以上每累计10元可得1张藏宝图，不足10元部分不跨周结转。').addNewline();
  md.addText('本轮截止后，未领取的达标奖励将通过个人邮件发放（含循环返利）。');

  const canClaim = data.eligible && (claimableTiers.length > 0 || (loop.configured && loop.canClaim && loop.claimableCount > 0));

  return { md, canClaim };
}

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, parentNext] = useEvent();

  const send = async (
    title: string,
    md: ReturnType<typeof Format.createMarkdown>,
    options?: {
      footer?: GuiFooter;
    }
  ) => {
    await message.send(
      FormatGui({ header: [{ label: '返回权益', command: '/我的权益', autoEnter: false }], isPrivate, bid, title, content: md, footer: options?.footer })
    );
  };

  try {
    const response = await runRobotBusiness(e, 'recharge.weekly-info', {}, parseBackendWeeklyRebate, parentNext, async reply => {
      await message.send(
        FormatGui({
          header: [{ label: '返回权益', command: '/我的权益', autoEnter: false }],
          isPrivate,
          bid,
          title: '周周返利',
          content: Format.createMarkdown().addText(reply.text)
        })
      );
    });

    if (response.handled) {
      return;
    }
    const data = response.data;

    if (data.mode === WEEKLY_CUMULATIVE_MODE) {
      const showAll = /\s全部$/.test(e.MessageText.trim());

      const { md, canClaim } = cumulativeView(data, showAll);
      const actions = canClaim
        ? [{ label: '一键领取全部返利', command: `/周周返利领取 全部 ${data.weekStart} ${data.loop.expectedLoopCount}`, autoEnter: false }]
        : [];

      await send('周周返利', md, {
        footer: [
          [...actions, { label: showAll ? '待领与下一档' : '查看全部档位', command: showAll ? '/周周返利' : '/周周返利 全部', autoEnter: false }],
          packNavigation
        ]
      });

      return;
    }
    const result = { ...data, dayRewards: data.rewards };

    const md = Format.createMarkdown();

    md.addText('当前为旧版逐日返利，暂不支持累充批领。').addNewline();
    md.addText(`今日：${result.todayLabel}`);
    md.addNewline();
    md.addText(`今日充值：${result.todayRechargeText}元/${result.thresholdYuan}元`);
    md.addNewline();

    for (const day of result.dayRewards) {
      const title = day.canClaim ? `${day.label} · 可领取` : `${day.label} · ${day.statusTag}`;

      md.addBlockquote(createQuoteMarkdown([title, day.rewardText]));
    }

    md.addNewline();

    await send('周周返利', md, {
      footer: [
        { label: '刷新周周返利', command: '/周周返利', autoEnter: false },
        { label: '充值', command: '/充值', autoEnter: false }
      ]
    });
  } catch (error) {
    logger.error('查询周周返利信息失败:', error);
    const md = Format.createMarkdown();

    md.addText('查询失败，请稍后再试。');
    await send('周周返利', md);
  }
});
