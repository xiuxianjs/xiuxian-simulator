import { useMessage } from '@src/utils/useMessage';
import { parseBackendNewcomerRechargeInfo } from '@src/api/bot/newcomer-recharge-queries';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, parentNext] = useEvent();

  const footer = [
    { label: '返回权益', command: '/我的权益', autoEnter: false },
    { label: '返回充值', command: '/充值', autoEnter: false }
  ];
  const frame = { isPrivate, bid, title: '新人返利' };
  const failure = async (reason: string) => {
    const ended = /已过新人期|活动已结束/.test(reason);

    await message.send(
      FormatGui({
        ...frame,
        content: Format.createMarkdown()
          .addText(ended ? '状态：活动已结束' : '状态：加载失败')
          .addNewline()
          .addText(reason),
        footer: ended ? footer : [{ label: '刷新', command: '/新人返利', autoEnter: false }, ...footer]
      })
    );
  };

  try {
    const response = await runRobotBusiness(e, 'recharge.newcomer-info', {}, parseBackendNewcomerRechargeInfo, parentNext, reply => failure(reply.text));

    if (response.handled) {
      return;
    }
    const data = response.data;

    if (!data.isInPeriod) {
      await failure('活动已结束，已过新人期。');

      return;
    }
    const available = data.rewards.filter(day => day.canClaim);
    const history = available.filter(day => day.day < data.currentDay);
    const md = Format.createMarkdown();
    const state = available.length ? `可领取 ${available.length} 天 · 历史可领 ${history.length} 天` : '暂无可领奖励';

    md.addText('状态：' + state).addNewline();
    md.addText(`期限：注册日起共 ${data.contentDays} 天`).addNewline();
    md.addText(`进度：第${data.currentDay}/${data.contentDays}天`).addNewline();
    md.addText(`今日充值：合资格实付 ${(data.todayRechargedAmount / 100).toFixed(2)}元 / 门槛 ${data.thresholdAmount / 100}元`).addNewline();
    if (data.todayRewardClaimed) {
      md.addText('今日奖励：已领取').addNewline();
    }
    if (history.length) {
      md.addText('一键领取包含历史未领返利。').addNewline();
    }
    if (!data.rewards.length) {
      md.addText('暂无奖励配置');
    }
    for (const day of data.rewards) {
      const title = day.canClaim && day.day === data.currentDay ? `第${day.day}天 · 可领取` : `第${day.day}天 · ${day.statusTag}`;

      md.addBlockquote(createQuoteMarkdown([title, `奖励：${day.rewardText}`]));
    }
    await message.send(
      FormatGui({
        ...frame,
        content: md,
        footer: [...(available.length ? [{ label: '一键领取', command: '/新人返利领取 全部', autoEnter: false }] : []), ...footer]
      })
    );
  } catch (error) {
    logger.error('查询新人狂欢信息失败:', error);
    await failure('查询失败，请稍后再试。');
  }
});
