import { useMessage } from '@src/utils/useMessage';

import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotActivityClaim, activityClaimFailureText } from '@src/api/bot/activity-points-robot';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

import { claimStatus, receiptFooter } from './rewardReceipt';

export const claimTier = (type: 'daily' | 'weekly') => onResponse(selects, async e => {
    const [message] = useMessage();
    const [, next] = useEvent();
    const title = type === 'daily' ? '日常活跃' : '周常活跃';
    const match = e.MessageText?.match(new RegExp(`领取${title}奖励\\s+(\\d+)`));
    const points = Number(match?.[1]);
    const args = match ? { mode: 'claim', requiredPoints: points } : { mode: 'usage' };
    const render = async (text: string, success = false) => {
      const status = success ? '领取成功' : claimStatus(text);
      const detail = status === '结果待核对' && !text.includes('待核对') ? text + '\n请先查看任务核对领取状态。' : text;
      const content = Format.createMarkdown()
        .addText('状态：' + status)
        .addNewline()
        .addText(detail);

      await message.send(FormatGui({ isPrivate: e.isPrivate ?? false, bid: e.UserId, title, content, footer: receiptFooter(title) }));
    };

    try {
      const loaded = await runRobotBusiness(e, `activity-points.claim-${type}`, args, parseRobotActivityClaim, next, reply => render(reply.text));

      if (loaded.handled) {
        return;
      }
      const { userName, requiredPoints, rewards, treasureMapBackfillOnly } = loaded.data;
      const rewardText = rewards.map(reward => `${reward.name}×${reward.amount}`).join('、') || '无';
      const result = treasureMapBackfillOnly ? '补领藏宝图成功，原宝箱奖励不重复发放' : `领取${title}奖励成功`;

      await render(`【${userName}】${result}！\n🎯 活跃度阈值：${requiredPoints}\n奖励：${rewardText}`, true);
    } catch (error) {
      await render(activityClaimFailureText(error, type, points));
    }
  });
