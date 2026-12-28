import { useMessage } from '@src/utils/useMessage';
import { parseBackendWeeklyRebate } from '@src/api/bot/weekly-rebate-queries';
import { WEEKLY_CUMULATIVE_MODE, type CumulativeWeeklyRebateQueryData } from '@src/api/schemas/weekly-rebate-query';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { createQuoteMarkdown, FormatGui, type GuiButton } from '@src/utils/messageHelper';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

const packNavigation = [
  { label: '日礼包', command: '/充值 日礼包', autoEnter: false },
  { label: '周礼包', command: '/充值 周礼包', autoEnter: false },
  { label: '月礼包', command: '/充值 月礼包', autoEnter: false }
];

function cumulativeView(data: CumulativeWeeklyRebateQueryData, showAll: boolean) {
  const md = Format.createMarkdown();

  const claimableTiers = data.rewards.filter(tier => data.eligible && !data.unavailableReason && tier.configured && !tier.claimed && tier.canClaim);
  const loop = data.loop;
  const canClaimLoop = data.eligible && !data.unavailableReason && loop.configured && loop.canClaim && loop.claimableCount > 0;
  const canClaim = claimableTiers.length > 0 || canClaimLoop;
  const state = data.unavailableReason ? '活动未开放' : !data.eligible ? '未达参与条件' : canClaim ? '有奖励可领取' : '暂无可领奖励';

  md.addText('状态：' + state).addNewline();
  md.addText(`本周截止：${data.deadlineText}`).addNewline();
  md.addText(`本周累充：${data.weekRechargeText}元`).addNewline();
  md.addText(`账号需满${data.minAccountDays}天才能参与周周返利（当前${data.daysSinceRegistration}天）`).addNewline();
  if (data.unavailableReason) {
    md.addText(data.unavailableReason).addNewline();
  }
  const nextTier = data.rewards.find(tier => tier.configured && !tier.claimed && tier.remainingAmount > 0);
  const visibleTiers = showAll ? data.rewards : data.rewards.filter(tier => claimableTiers.includes(tier) || tier === nextTier);

  if (claimableTiers.length) {
    md.addText(`待领取：${claimableTiers.map(tier => tier.label).join('、')}`).addNewline();
  }
  for (const tier of visibleTiers) {
    const claimable = claimableTiers.includes(tier);
    const status = tier.claimed ? '已领取' : data.unavailableReason ? '活动未开放' : !tier.configured ? '奖励待配置' : claimable ? '可领取' : tier.statusTag;
    const card = Format.createMarkdown().addBold(tier.label).addNewline().addText(`状态：${status}`).addNewline();

    card.addText(`奖励：${tier.configured ? tier.rewardText : '奖励待配置'}`);
    if (!data.unavailableReason && !tier.claimed && tier.remainingAmount > 0) {
      card.addNewline().addText(`距本档还差：${tier.remainingText}元`);
    }
    md.addBlockquote(card);
  }
  const loopCard = Format.createMarkdown().addBold('循环返利').addNewline();

  const loopStatus = data.unavailableReason
    ? '活动未开放'
    : loop.configured && loop.claimedCount > 0 && !loop.claimableCount && data.eligible
      ? '已领取当前可得奖励'
      : loop.statusTag;

  loopCard.addText(`状态：${loopStatus}`).addNewline();
  loopCard.addText(`累计可得：${loop.totalCount}次 · 已领：${loop.claimedCount}次 · 当前可领：${loop.claimableCount}次`).addNewline();
  loopCard.addText(`奖励：${loop.configured ? loop.rewardText : '奖励待配置'}`);
  md.addBlockquote(loopCard);
  if (loop.configured && !data.unavailableReason) {
    md.addText(
      `${loop.baseAmount / 100}元以上每累计${loop.stepAmount / 100}元可得${loop.quantity}张${loop.name}，不足${loop.stepAmount / 100}元部分不跨周结转。`
    ).addNewline();
  }
  if (!data.unavailableReason) {
    md.addText('本轮截止后，未领取的达标奖励将通过个人邮件发放（含循环返利）。');
  }

  return { md, canClaim };
}

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, parentNext] = useEvent();

  const back = [
    { label: '返回权益', command: '/我的权益', autoEnter: false },
    { label: '返回充值', command: '/充值', autoEnter: false }
  ];
  const showAll = /\s全部$/.test(e.MessageText.trim());
  const send = async (md: ReturnType<typeof Format.createMarkdown>, footer: GuiButton[][] = []) => {
    await message.send(FormatGui({ isPrivate, bid, title: '周周返利', content: md, footer: [...footer, back] }));
  };
  const failure = async (reason: string) => {
    const content = Format.createMarkdown().addText('状态：加载失败').addNewline().addText(reason);

    await send(content, [[{ label: '刷新周周返利', command: showAll ? '/周周返利 全部' : '/周周返利', autoEnter: false }]]);
  };

  try {
    const response = await runRobotBusiness(e, 'recharge.weekly-info', {}, parseBackendWeeklyRebate, parentNext, reply => failure(reply.text));

    if (response.handled) {
      return;
    }
    const data = response.data;

    if (data.mode === WEEKLY_CUMULATIVE_MODE) {
      const { md, canClaim } = cumulativeView(data, showAll);
      const actions = canClaim
        ? [{ label: '一键领取全部返利', command: `/周周返利领取 全部 ${data.weekStart} ${data.loop.expectedLoopCount}`, autoEnter: false }]
        : [];

      await send(md, [
        [...actions, { label: showAll ? '待领与下一档' : '查看全部档位', command: showAll ? '/周周返利' : '/周周返利 全部', autoEnter: false }],
        packNavigation
      ]);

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

    await send(md, [[{ label: '刷新周周返利', command: '/周周返利', autoEnter: false }]]);
  } catch (error) {
    logger.error('查询周周返利信息失败:', error);
    await failure('查询失败，请稍后再试。');
  }
});
