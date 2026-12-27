import { periodReceipt } from '../rewardReceipt';
import { onResponse } from 'alemonjs';
import { selects } from '@src/response/config';
import { parseRobotGuildMilestonesClaimAll } from '@src/api/bot/guild-claims-robot-query';
import { runRoutine, receiptPage } from '../routineView';

export default onResponse(selects, async e => {
  const msg = e.MessageText?.trim() || '';
  const isDaily = /^[!！/#＃]?(?:领取全部|一键领取)宗门日活奖励$/.test(msg);
  const isWeekly = /^[!！/#＃]?(?:领取全部|一键领取)宗门周活奖励$/.test(msg);

  if (/^[!！/#＃]?一键领取宗门活跃奖励$/.test(msg)) {
    await runRoutine(
      e,
      'guild.milestone-claim-all',
      { type: 'both' },
      value => {
        const row = value && typeof value === 'object' ? value : {};

        return [periodReceipt('宗门日常', 'daily' in row && row.daily), periodReceipt('宗门周常', 'weekly' in row && row.weekly)];
      },
      false,
      sections => ({
        title: '宗门活跃奖励',
        sections,
        footer: [
          { label: '宗门日常', command: '/宗门日常' },
          { label: '宗门周常', command: '/宗门周常' },
          { label: '今日待办', command: '/任务面板 待办' }
        ]
      })
    );

    return;
  }
  if (!isDaily && !isWeekly) {
    return;
  }
  const args = { type: isDaily ? 'daily_activity' : 'weekly_activity' };

  await runRoutine(e, 'guild.milestone-claim-all', args, parseRobotGuildMilestonesClaimAll, isWeekly, data => {
    if (!data.claimed.length) {
      return receiptPage(isWeekly, '结果待核对', ['请核对原回执和当前领取状态，避免重复提交。']);
    }
    const lines = ['已领取 ' + data.claimed.length + ' 档 · ' + data.claimed.map(item => '#' + item.id).join('、'), data.message];

    if (data.partial) {
      lines.push('已列出的奖励已经领取，后续失败不代表整批回滚。请核对剩余奖励。系统不自动重新领取整批奖励。');
    }

    return receiptPage(isWeekly, data.partial ? '部分领取' : '领取成功', lines);
  });
});
