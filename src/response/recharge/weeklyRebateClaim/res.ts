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
  const send = async (md: ReturnType<typeof Format.createMarkdown>, cumulative = false) => {
    const back = [
      { label: '返回周周返利', command: '/周周返利', autoEnter: false },
      { label: '返回权益', command: '/我的权益', autoEnter: false },
      { label: '返回充值', command: '/充值', autoEnter: false }
    ];

    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '周周返利',
        content: md,
        footer: cumulative
          ? [
              [
                { label: '日礼包', command: '/充值 日礼包', autoEnter: false },
                { label: '周礼包', command: '/充值 周礼包', autoEnter: false },
                { label: '月礼包', command: '/充值 月礼包', autoEnter: false }
              ],
              back
            ]
          : back
      })
    );
  };
  const pending = () => send(Format.createMarkdown().addText('状态：结果待核对').addNewline().addText('请返回周周返利核对，避免重复提交。'));
  const feedback = async (reason: string) => {
    if (/结果待核对|暂未确认|暂时不可用|领取失败|响应不完整|超时|内部错误/.test(reason)) {
      await pending();

      return;
    }
    const status = /尚未初始化|尚未完成数据初始化|活动未开放|奖励尚未配置/.test(reason)
      ? '活动未开放'
      : /已领取/.test(reason)
        ? '已领取'
        : /没有可领取|未达到|需满|暂无可领/.test(reason)
          ? '暂无可领'
          : /已截止|已结束|已变化|请刷新/.test(reason)
            ? '请核对本周进度'
            : '领取未完成';

    await send(
      Format.createMarkdown()
        .addText('状态：' + status)
        .addNewline()
        .addText(reason)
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
      reply => feedback(reply.text)
    );

    if (response.handled) {
      return;
    }
    claims = response.data;
    if (claims.some(item => !item.issued.length)) {
      throw new Error('周周返利到账明细缺失');
    }
    if (batch) {
      const [, , week, count] = e.MessageText.trim().split(/\s+/);
      const keys = new Set<string>();

      for (const item of claims) {
        if (!('kind' in item) || item.weekStart !== week || (item.kind === 'loop' && item.toCount !== Number(count))) {
          throw new Error('周周返利批领回执不完整');
        }
        keys.add(item.kind === 'loop' ? item.kind : String(item.thresholdAmount));
      }
      if (keys.size !== claims.length) {
        throw new Error('周周返利批领回执重复');
      }
    }
  } catch (error) {
    logger.error('领取周周返利奖励失败:', error);
    await pending();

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
    const result = claims.some(item => 'delivery' in item && item.delivery === 'mail') ? '发放明细' : '已领取';

    md.addText(`结果：${result}${parts.join('、')}`).addNewline();
    if ('weekStart' in data) {
      md.addText('周次：' + data.weekStart + ' 起').addNewline();
    }
    for (const item of claims) {
      if (!('kind' in item)) {
        await pending();

        return;
      }
      md.addBlockquote(
        createQuoteMarkdown([
          item.label + (item.delivery === 'mail' ? ' · 已发个人邮件' : ' · 已领取'),
          `${item.delivery === 'mail' ? '邮件奖励' : '获得'}：${issuedRewardText(item.issued)}`
        ])
      );
    }
    await send(md, true);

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
    await send(Format.createMarkdown().addBlockquote(quote), true);

    return;
  }
  const label = DAY_LABELS[data.dayIndex] ?? `第${data.dayIndex}天`;

  await send(Format.createMarkdown().addBlockquote(createQuoteMarkdown([`${label} · 已领取`, `获得：${rewardText}`])));
});
