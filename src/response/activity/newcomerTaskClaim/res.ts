import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotNewcomerTaskReward } from '@src/api/bot/newcomer-activity';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, logger, onResponse, useEvent } from 'alemonjs';
import { buildBubble } from '@src/response/presentation';

/**
 * 新人任务领取指令
 * 批领已达标奖励，兼容旧消息中的单档指令
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();

  const text = e.MessageText.trim();
  const match = text.match(/^[/!！#＃]?新人任务领取\s+(全部|\d+)$/u);
  const all = match?.[1] === '全部';
  const footer = all ? [{ label: '返回新人狂欢', command: '/新人狂欢' }] : [];

  try {
    const taskConfigId = match && !all ? parseInt(match[1], 10) : null;
    const loaded = await runRobotBusiness(
      e,
      'newcomer-activity.claim-task',
      all ? { claimAll: true } : { taskConfigId },
      value => {
        const result = parseRobotNewcomerTaskReward(value);

        if (all && !result.claimedCount) {
          throw new Error('缺少批领档数');
        }

        return result;
      },
      next,
      async reply => {
        await message.send(FormatGui({ isPrivate, bid, title: '', content: Format.createMarkdown().addText(reply.text), footer }));
      }
    );

    if (loaded.handled) {
      return;
    }
    const reward = loaded.data;
    const rewardParts: string[] = [];

    if (reward.spiritCrystal > 0) {
      rewardParts.push(`灵晶×${reward.spiritCrystal}`);
    }

    if (reward.vipExpYuan > 0) {
      rewardParts.push(`VIP经验+${reward.vipExpYuan}`);
    }

    const rewardText = rewardParts.join('、') || '无';

    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '新人狂欢',
        status: 'done',
        footer,
        sections: [{ lines: [all ? `已领取 ${reward.claimedCount} 档历练奖励` : '任务里程碑奖励领取成功！', `获得：${rewardText}`] }]
      })
    );
  } catch (error) {
    logger.error('领取新人任务奖励失败:', error);
    const md = Format.createMarkdown();

    md.addText(all ? '领取结果暂未确认，请返回初入仙途核对。' : '领取失败，请稍后再试。');

    void message.send(FormatGui({ isPrivate, bid, title: '', content: md, footer }));
  }
});
