import { combinedReceipt, claimStatus, receiptFooter } from '../rewardReceipt';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotActivityClaimAll } from '@src/api/bot/activity-points-robot';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { buildBubble } from '@src/response/presentation';
import { Format, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const msg = e.MessageText?.trim() || '';
  const isDaily = /^[!！/#＃]?(?:领取全部|一键领取)日常活跃奖励$/.test(msg);
  const isWeekly = /^[!！/#＃]?(?:领取全部|一键领取)周常活跃奖励$/.test(msg);

  const [, next] = useEvent();

  if (/^[!！/#＃]?一键领取活跃奖励$/.test(msg)) {
    const show = async (sections: ReturnType<typeof combinedReceipt>) => {
      await message.send(
        buildBubble({
          isPrivate,
          bid,
          title: '活跃奖励',
          sections,
          footer: [
            [
              { label: '日常进度', command: '/日常活跃' },
              { label: '周常进度', command: '/周常活跃' },
              { label: '查看待办', command: '/任务面板 待办' }
            ],
            [{ label: '返回更多', command: '/更多' }]
          ]
        })
      );
    };
    const result = await runRobotBusiness(e, 'activity-points.claim-all', {}, combinedReceipt, next, async reply => {
      await show([{ title: claimStatus(reply.text), lines: [reply.text] }]);
    }).catch(() => ({ handled: false as const, data: combinedReceipt(null) }));

    if (!result.handled) {
      await show(result.data);
    }

    return;
  }
  if (!isDaily && !isWeekly) {
    return;
  }

  const type = isDaily ? 'daily' : 'weekly';
  const title = isDaily ? '日常活跃' : '周常活跃';
  const footer = receiptFooter(title);
  const renderFailure = async (text: string) => {
    const status = claimStatus(text);
    const detail = status === '结果待核对' && !text.includes('待核对') ? text + '\n请先查看任务核对领取状态。' : text;
    const content = Format.createMarkdown()
      .addText('状态：' + status)
      .addNewline()
      .addText(detail);

    await message.send(FormatGui({ isPrivate, bid, title, content, footer }));
  };

  try {
    const loaded = await runRobotBusiness(e, `activity-points.claim-all-${type}`, {}, parseRobotActivityClaimAll, next, reply => renderFailure(reply.text));

    if (loaded.handled) {
      return;
    }
    const result = { data: loaded.data };
    const md = Format.createMarkdown()
      .addText(result.data.partial ? '状态：部分已领取' : '状态：领取成功')
      .addNewline();

    md.addText(
      result.data.partial
        ? `已领取部分${type === 'daily' ? '日常' : '周常'}活跃奖励：`
        : `【${result.data.userName}】一键领取${type === 'daily' ? '日常' : '周常'}活跃奖励成功！`
    );
    md.addNewline();
    md.addNewline();

    if (result.data.taskRewards.length > 0) {
      md.addText(`任务奖励：${result.data.taskRewards.map(reward => `${reward.name}×${reward.amount}`).join('、')}`);
      md.addNewline();
    }

    for (const item of result.data.claimed) {
      const rewardText = item.rewards.length > 0 ? item.rewards.map(reward => `${reward.name}×${reward.amount}`).join('、') : '无';

      md.addText(`🎯 ${item.requiredPoints}点：${rewardText}`);
      md.addNewline();
    }

    if (result.data.partial && result.data.error) {
      md.addText(`剩余奖励领取失败：${result.data.error}`);
    }
    await message.send(FormatGui({ isPrivate, bid, title, content: md, footer }));
  } catch {
    await renderFailure(`${title}奖励领取结果待核对，请先查看领取状态。`);
  }
});
