import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotMonthCardClaim } from '@src/api/bot/membership-claim';
import { useMessage } from '@src/utils/useMessage';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { logger, onResponse, useEvent } from 'alemonjs';

/**
 * 月卡一键领取
 * 领取当前可领取的所有每日奖励
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const [, next] = useEvent();
  const frame = {
    isPrivate,
    bid,
    title: '月卡奖励',
    footer: [{ label: '返回权益', command: '/我的权益', autoEnter: false }]
  };
  const calendar = { label: '奖励日历', command: '/我的权益 月卡日历' };
  const renderFailure = async (reply: { text: string }) => {
    const reason = reply.text.split('\n\n')[0];
    const inactive = reason.includes('尚未开通月卡或月卡已过期');
    const empty = reason.includes('今日暂无可领取的奖励');
    const review = reason.includes('月卡购买记录待核对');
    const text = inactive
      ? '月卡未生效。'
      : empty
        ? '今日暂无可领。'
        : review
          ? '月卡购买记录待核对，暂不可领取，请联系管理员。'
          : '领取结果待确认，请查看月卡奖励。';
    const detail = inactive
      ? '查看月卡状态和可补领的奖励。'
      : empty
        ? '奖励日历可查看已发和未到领取日的奖励。'
        : review
          ? '核对完成后再查看可领天数。'
          : '请先核对奖励日历，避免重复提交。';

    await message.send(
      buildBubble({
        ...frame,
        sections: [
          {
            lines: ['状态：' + text, detail],
            actions: [{ label: '查看月卡', command: '/我的权益 月卡' }, ...(inactive || review ? [] : [calendar])]
          }
        ]
      })
    );
  };

  try {
    const loaded = await runRobotBusiness(e, 'membership.claim-month-card', {}, parseRobotMonthCardClaim, next, renderFailure);

    if (loaded.handled) {
      return;
    }
    const { days, rewards, status } = loaded.data;

    await message.send(
      buildBubble({
        ...frame,
        sections: [
          { lines: [`结果：已领取 ${days} 天奖励`] },
          { title: '本次到账', lines: [`灵晶 ×${rewards.spiritCrystal}`, `精力丹 ×${rewards.huanHunDan} · 元力丹 ×${rewards.yangShenDan}`] },
          {
            title: '月卡进度',
            lines: [
              `累计已发 ${status.claimedCount} 天 · 后续待发 ${status.upcomingCount} 天`,
              ...(status.prepaidCount > 0 ? [`其中 ${status.prepaidCount} 天已提前发放，解锁后不再重复领取`] : [])
            ],
            actions: [calendar]
          }
        ]
      })
    );
  } catch (error) {
    logger.error('月卡一键领取失败:', error);
    await renderFailure({ text: '领取失败，请稍后再试或联系运营。' });
  }
});
