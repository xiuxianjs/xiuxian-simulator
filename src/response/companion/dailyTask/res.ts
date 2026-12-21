import { parseRobotCompanionTasks } from '@src/api/bot/companion-robot-query';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { companionQueryView, backToCompanion } from '../queryView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').trim().match(/^[!！/#＃]?道侣任务(?:\s+(.*))?\s*$/);

  if (!match) {
    return next();
  }
  const args = match[1]?.trim() ?? '';
  const view = companionQueryView(e, true);

  try {
    const response = await runRobotBusiness(e, 'companion.tasks', { args }, parseRobotCompanionTasks, next, view.render, undefined, view.handleError);

    if (response.handled) {
      return;
    }
    const result = response.data;

    if (result.code === 'AUTO_CLAIM_HINT') {
      await view.send([{ lines: ['状态：任务奖励自动发放。', result.data.message], actions: [{ label: '查看任务', command: '/道侣任务' }] }]);

      return;
    }
    const tasks = result.data.tasks;

    await view.send(
      [
        {
          lines: [
            !tasks.length
              ? '状态：暂无道侣任务。'
              : tasks.every(task => task.completedCount >= task.dailyLimit)
                ? '状态：今日任务全部完成。'
                : '状态：今日道侣任务。',
            '说明：完成活动后同心值自动发放。'
          ]
        },
        ...tasks.map(task => ({
          title: task.name,
          id: task.index,
          lines: [
            `状态：${task.completedCount >= task.dailyLimit ? '已完成' : task.completedCount > 0 ? '进行中' : '未开始'}`,
            `进度：${task.completedCount}/${task.dailyLimit}`,
            `同心值奖励：${task.rewardDesc}`,
            `已获得：${task.earnedTongxin} 同心值`
          ]
        }))
      ],
      [[{ label: '双修', command: '/双修' }], [backToCompanion]]
    );
  } catch {
    await view.failure();
  }
});
