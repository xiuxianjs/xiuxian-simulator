import { onResponse } from 'alemonjs';
import { parseRobotGuildMining } from '@src/api/bot/guild-activity-robot-query';
import { selects } from '@src/response/config';
import { runRoutine, receiptPage } from '../routineView';

const title = '宗门采矿';

export default onResponse(selects, e => runRoutine(
    e,
    'guild.mining',
    {},
    parseRobotGuildMining,
    false,
    ({ outcome, receipt, message }) => {
      const status = outcome === 'started' ? '启动成功' : outcome === 'in_progress' ? '尚未到结算时间' : '结算成功';
      const lines = [receipt.guildName + ' #' + receipt.guildId, '结算条件：每满1小时可结算，最多累计6小时', message];

      if (outcome === 'in_progress') {
        lines.push('距下次结算：' + receipt.remainingSeconds + '秒。重复请求不会加快产出。');
      }
      if (outcome === 'settled' && receipt.dailyActivityAdded === 0) {
        lines.push('本次日活：+0');
      }

      return { ...receiptPage(false, status, lines), title };
    },
    { title }
  )
);
