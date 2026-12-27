import { onResponse } from 'alemonjs';
import { selects } from '@src/response/config';
import { parseRobotGuildWeekly } from '@src/api/bot/guild-daily-robot-query';
import { runRoutine, routinePage } from '../routineView';
export default onResponse(selects, e => runRoutine(e, 'guild.weekly', {}, parseRobotGuildWeekly, true, ({ data }) => {
    const level = data.stipendLevelMultiplier.toFixed(1);
    const activity = data.stipendActivityMultiplier.toFixed(1);

    return routinePage(
      true,
      data,
      `本周活跃度：${data.weeklyActivity}/${data.weeklyActivityMax}`,
      {
        title: '本周任务',
        lines: data.weeklyTasks.map(
          task => `${task.completed ? '已完成' : '进行中'} · ${task.label}（${task.progress}/${task.target}${task.unit}）\n完成奖励：+${task.activityReward}活跃、${task.bonusText}`
        )
      },
      {
        title: '本周俸禄',
        lines: [
          data.stipendStatus || '请刷新宗门周常核对领取状态',
          `领取条件：周活跃度达到${data.stipendThreshold}点`,
          `预计俸禄：${data.stipendPreviewAmount}灵石`,
          `基础${data.stipendBaseAmount} × 宗门${data.stipendGuildLevel}级${level}倍 × 活跃${activity}倍`
        ],
        actions: data.canClaimStipend ? [{ label: '领取俸禄', command: '/领取宗门俸禄' }] : []
      }
    );
  })
);
