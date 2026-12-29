import { useMessage } from '@src/utils/useMessage';
import { NEWCOMER_CONTENT_DAYS } from '@src/constants/recharge';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotNewcomerLogin } from '@src/api/bot/checkin-robot-query';
import { selects } from '@src/response/config';
import type { GuiButton } from '@src/utils/messageHelper';
import { FormatGui, createQuoteMarkdown } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

/**
 * 新人狂欢签到指令
 * 前6天仅领取当天；第7天奖励可在剩余活动期内领取一次
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const render = async (status: string, lines: string[], day?: number) => {
    const content = Format.createMarkdown().addText(`状态：${status}`).addNewline();

    content.addBlockquote(createQuoteMarkdown(lines));
    const actions: GuiButton[] = [{ label: '查看狂欢日历', command: '/签到日历 狂欢' }];

    if (day && day <= 6) {
      actions.push({ label: '查看历练', command: `/初入仙途 ${day}` });
    }
    if (day) {
      actions.push({ label: '返回初入仙途', command: '/初入仙途' });
    }
    await message.send(
      FormatGui({
        isPrivate: e.isPrivate ?? false,
        bid: e.UserId,
        title: '【初入仙途】新人狂欢签到',
        content,
        footer: [actions, [{ label: '返回签到概览', command: '/签到概览' }]]
      })
    );
  };
  const feedback = async (text: string) => {
    const [first, ...details] = text.split('\n');

    if (first.includes('试炼期已过')) {
      await render('活动已结束', [first.replace('，活动截止：', '。\n活动截止：'), ...details]);
    } else if (first.includes('已过期')) {
      await render('奖励已过期', [first, ...details]);
    } else if (first.includes('已领取')) {
      await render('已领取', [first, ...details]);
    } else if (first.includes('本次未领取') || first.includes('尚未解锁') || first.includes('踏入仙途')) {
      await render('暂不可领取', [first, ...details]);
    } else {
      await render('结果待核对', ['请查看狂欢日历核对领取状态，避免重复提交。', ...details]);
    }
  };

  try {
    const loaded = await runRobotBusiness(e, 'checkin.newcomer-login', {}, parseRobotNewcomerLogin, next, reply => feedback(reply.text));

    if (loaded.handled) {
      return;
    }
    const result = loaded.data;
    const progress = result.activityDay
      ? [`活动第${result.activityDay}天 · 截止${result.deadline}`, `累计已领${result.claimedDays}/${NEWCOMER_CONTENT_DAYS}档`]
      : [];
    const rules = ['前6天错过不可补领。', '第7天奖励可在第7–14天领取一次。'];

    if (result.code === 'NO_CLAIMABLE' && !result.activityDay) {
      await render('暂无可领', rules);

      return;
    }
    if (result.code !== 'OK') {
      const detail =
        result.code === 'ALL_CLAIMED'
          ? `已完成全部${NEWCOMER_CONTENT_DAYS}天签到`
          : result.activityDay && result.activityDay >= 7
            ? '第7天奖励已领取'
            : '当前签到奖励已领取';

      await render('已领取', [detail, ...progress, ...rules]);

      return;
    }
    const { claimDay, spiritCrystal, grantedItems } = result.data;
    const rewards = spiritCrystal > 0 ? [`灵晶×${spiritCrystal}`, ...grantedItems] : grantedItems;

    await render('领取成功', [`第${claimDay}天修行完成`, rewards.length ? `获得：${rewards.join('、')}` : '本次无奖励物品', ...progress, ...rules], claimDay);
  } catch {
    await feedback('');
  }
});
