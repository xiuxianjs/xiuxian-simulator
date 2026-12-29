import { routine } from '@src/response/taskPanel/routine';
import { useMessage } from '@src/utils/useMessage';

import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotActivityPoints } from '@src/api/bot/activity-points-robot';
import { selects } from '@src/response/config';
import { currencyText, kvLine, QUANTITY_MARK } from '@src/response/presentation';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
export const activityPanel = (type: 'daily' | 'weekly') => onResponse(selects, async e => {
    const label = type === 'daily' ? '日常' : '周常';
    const title = label + '活跃';
    const [message] = useMessage();
    const bid = e?.UserId;
    const isPrivate = e.isPrivate ?? false;

    const [, next] = useEvent();
    const renderFailure = async (text: string) => {
      const content = Format.createMarkdown().addText('状态：加载失败\n' + text);

      await message.send(
        FormatGui({
          isPrivate,
          bid,
          title,
          content,
          footer: [
            { label: '重新查看', command: '/' + title, autoEnter: false },
            { label: '返回更多', command: '/更多', autoEnter: false }
          ]
        })
      );
    };

    try {
      const loaded = await runRobotBusiness(
        e,
        `activity-points.${type}`,
        {},
        value => parseRobotActivityPoints(value, type),
        next,
        reply => renderFailure(reply.text)
      );

      if (loaded.handled) {
        return;
      }
      const contentMd = Format.createMarkdown();
      const { currentPoints, tasks, rewards, taskRewardsCanClaim } = loaded.data;
      const claimable = rewards.some(r => r.canClaim === true || r.treasureMapClaimable === true);
      const completed = tasks.filter(task => task.completed).length;
      const status = claimable || taskRewardsCanClaim ? '有奖励可领' : '暂无可领';

      contentMd.addText(`状态：${status} · 当前活跃度：${currentPoints}`).addNewline();
      if (loaded.data.treasureMapsUnavailableReason) {
        contentMd.addText(loaded.data.treasureMapsUnavailableReason).addNewline();
      }
      if (taskRewardsCanClaim) {
        contentMd.addText('有已完成任务的奖励待领取').addNewline();
      }

      contentMd.addBold(`${type === 'daily' ? '今日' : '本周'}任务 · 已完成${completed}/${tasks.length}`);
      contentMd.addNewline();

      if (tasks.length === 0) {
        contentMd.addText(`暂无${label}任务配置。`);
        contentMd.addNewline();
      } else {
        contentMd.addText('◆ 已完成   ◇ 进行中').addNewline();
        for (const task of tasks) {
          const status = task.completed ? '◆' : '◇';
          const progress = `${task.currentValue}/${task.targetValue}`;

          contentMd.addText(`${status} ${task.name}（${progress}）+${task.activityPoints}活跃`);
          contentMd.addNewline();

          if (task.rewardName && task.rewardQuantity > 0) {
            const amount = task.rewardQuantity.toLocaleString('zh-CN');

            contentMd.addText(kvLine('完成奖励', `${currencyText(task.rewardName)} ${QUANTITY_MARK}${amount}`));
            contentMd.addNewline();
          }
        }
      }

      if (rewards.length > 0) {
        contentMd.addNewline();
        contentMd.addBold('活跃度奖励 · 达标后可领取');
        contentMd.addNewline();

        for (const points of [...new Set(rewards.map(reward => reward.requiredPoints))].sort((a, b) => a - b)) {
          const rows = rewards.filter(reward => reward.requiredPoints === points);
          const canClaim = rows.some(reward => reward.canClaim);
          const claimed = rows.every(reward => reward.claimed);
          const backfill = rows.some(row => row.treasureMapClaimable);
          const status = claimed && backfill ? '【可补领藏宝图】' : canClaim || backfill ? '🎁' : claimed ? '【已领取】' : '【未达标】';
          const rewardNames = rows.map(reward => `${reward.name} ${QUANTITY_MARK}${reward.quantity}`);

          const maps = Math.max(0, ...rows.map(row => row.treasureMapQuantity));

          if (type === 'weekly' && maps) {
            rewardNames.push(`藏宝图 ${QUANTITY_MARK}${maps}`);
          }
          contentMd.addText(`${status} ${points}点：${rewardNames.join('、')}`);
          contentMd.addNewline();
        }
      }

      await message.send(
        FormatGui({
          isPrivate,
          bid,
          title,
          header: [
            { label: '日常活跃', selected: type === 'daily', command: '/日常活跃', autoEnter: false },
            { label: '周常活跃', selected: type === 'weekly', command: '/周常活跃', autoEnter: false }
          ],
          content: contentMd,
          footer: [
            [
              ...(claimable || taskRewardsCanClaim
                ? [
                    { label: '一键领取', command: `/一键领取${title}奖励`, autoEnter: false },
                    { ...routine, autoEnter: false }
                  ]
                : []),
              { label: '今日待办', command: '/任务面板 待办', autoEnter: false }
            ],
            [{ label: '返回更多', command: '/更多', autoEnter: false }]
          ]
        })
      );
    } catch {
      await renderFailure(`查看${title}失败，请稍后再试。`);
    }
  });
