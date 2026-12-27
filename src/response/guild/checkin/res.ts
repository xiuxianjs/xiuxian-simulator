import { onResponse } from 'alemonjs';
import { parseRobotGuildCheckin } from '@src/api/bot/guild-daily-robot-query';
import { selects } from '@src/response/config';
import { runRoutine, receiptPage } from '../routineView';

export default onResponse(selects, e => runRoutine(
    e,
    'guild.checkin',
    {},
    parseRobotGuildCheckin,
    false,
    ({ data }) => ({
      ...receiptPage(false, '签到成功 · 今日已完成', ['本周累计签到：' + data.receipt.weeklyCheckinCount + '次', data.message]),
      title: '宗门签到'
    }),
    { title: '宗门签到' }
  )
);
