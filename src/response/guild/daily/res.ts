import { onResponse } from 'alemonjs';
import { selects } from '@src/response/config';
import { parseRobotGuildDaily } from '@src/api/bot/guild-daily-robot-query';
import { runRoutine, routinePage } from '../routineView';
const commands = { checkin: '/宗门签到', mining: '/宗门采矿', exchange: '', worship: '/祭祀祖师', storyline: '/宗门主线' } as const;

export default onResponse(selects, e => runRoutine(e, 'guild.daily', {}, parseRobotGuildDaily, false, ({ data }) => routinePage(false, data, `今日活跃度：${data.dailyActivity}/${data.dailyActivityMax}`, {
      title: '今日任务',
      lines: data.dailyTasks.map(task => task.line),
      lineActions: data.dailyTasks.map(task => {
        const command = commands[task.key];

        return task.actionAvailable && command ? [{ label: task.actionLabel, command }] : [];
      })
    })
  )
);
