import { claimReceipts } from '../claimReceipts';
import { useMessage } from '@src/utils/useMessage';
import { parseRobotWeeklyRebateClaim } from '@src/api/bot/weekly-rebate-claim';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { issuedRewardText } from '@src/utils/issuedRewardText';
import { selects } from '@src/response/config';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

const DAY_LABELS = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日', '满勤大奖'];

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, parentNext] = useEvent();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const send = async (title: string, md: ReturnType<typeof Format.createMarkdown>, cumulative = false) => {
    await message.send(
      FormatGui({
        header: [{ label: '返回权益', command: '/我的权益', autoEnter: false }],
        isPrivate,
        bid,
        title,
        content: md,
        footer: cumulative
          ? [
              [{ label: '周周返利', command: '/周周返利', autoEnter: false }],
              [
                { label: '日礼包', command: '/充值 日礼包', autoEnter: false },
                { label: '周礼包', command: '/充值 周礼包', autoEnter: false },
                { label: '月礼包', command: '/充值 月礼包', autoEnter: false }
              ]
            ]
          : [{ label: '周周返利', command: '/周周返利', autoEnter: false }]
      })
    );
  };
  const batch = /^[/!！#＃]?周周返利领取\s+全部(?:\s|$)/u.test(e.MessageText.trim());
  let claims: ReturnType<typeof parseRobotWeeklyRebateClaim>[];

  try {
    const response = await runRobotBusiness(
      e,
      'recharge.weekly-rebate-claim',
      { input: e.MessageText ?? '' },
      value => claimReceipts(value, batch, parseRobotWeeklyRebateClaim),
      parentNext,
      async reply => {
        await message.send(
          FormatGui({
            header: [{ label: '返回权益', command: '/我的权益', autoEnter: false }],
            isPrivate,
            bid,
            title: '周周返利',
            content: Format.createMarkdown().addText(reply.text),
            ...(batch ? { footer: [{ label: '刷新周周返利', command: '/周周返利', autoEnter: false }] } : {})
          })
        );
      }
    );

    if (response.handled) {
      return;
    }
    claims = response.data;
  } catch (error) {
    logger.error('领取周周返利奖励失败:', error);
    await send('周周返利', Format.createMarkdown().addText(error instanceof Error ? error.message : '领取失败，请稍后再试。'));

    return;
  }
  const data = claims[0];

  if (batch) {
    const md = Format.createMarkdown();
    const tiers = claims.filter(item => 'kind' in item && item.kind === 'tier').length;
    const loop = claims.find(item => 'kind' in item && item.kind === 'loop');
    const parts = tiers ? [`固定奖励 ${tiers} 档`] : [];

    if (loop && 'kind' in loop && loop.kind === 'loop') {
      parts.push(`循环返利 ${loop.claimedCount} 次`);
    }
    md.addText(`已领取${parts.join('、')}`).addNewline();
    for (const item of claims) {
      if (!('kind' in item)) {
        await send('周周返利', Format.createMarkdown().addText('批领回执不完整，请返回周周返利核对。'));

        return;
      }
      md.addBlockquote(createQuoteMarkdown([item.label, `${item.delivery === 'mail' ? '邮件奖励' : '获得'}：${issuedRewardText(item.issued)}`]));
    }
    await send('周周返利', md, true);

    return;
  }
  const rewardText = issuedRewardText(data.issued);

  if ('kind' in data) {
    const mailed = data.delivery === 'mail';
    const quote = Format.createMarkdown()
      .addBold(`${data.label} · ${mailed ? '已发个人邮件' : '已领取'}`)
      .addNewline();

    if (data.kind === 'loop') {
      quote.addText(`本次领取：${data.claimedCount}次`).addNewline();
    }
    quote.addText(`${mailed ? '邮件奖励' : '获得'}：${rewardText}`);
    await send('周周返利', Format.createMarkdown().addBlockquote(quote), true);

    return;
  }
  const label = DAY_LABELS[data.dayIndex] ?? `第${data.dayIndex}天`;

  await send('周周返利', Format.createMarkdown().addBlockquote(createQuoteMarkdown([`${label} · 已领取`, `获得：${rewardText}`])));
});
