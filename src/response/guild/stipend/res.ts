import { onResponse } from 'alemonjs';
import { selects } from '@src/response/config';
import { parseRobotGuildStipend } from '@src/api/bot/guild-claims-robot-query';
import { runRoutine, receiptPage } from '../routineView';
export default onResponse(selects, e => runRoutine(e, 'guild.stipend-claim', {}, parseRobotGuildStipend, true, data => receiptPage(true, '领取成功', ['本周活跃度：' + data.receipt.weeklyActivity + '点', data.message])
  )
);
