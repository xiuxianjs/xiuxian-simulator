import { parseRobotGuildMilestonesClaimAll } from '@src/api/bot/guild-claims-robot-query';

export function periodReceipt(title: string, value: unknown) {
  const pending = { title, lines: ['结果待核对，请查看本周期进度和原回执。'] };

  if (!value || typeof value !== 'object' || !('state' in value)) {
    return pending;
  }
  if (value.state === 'empty') {
    return { title, lines: ['没有可领取的奖励'] };
  }
  if (value.state !== 'settled' || !('receipt' in value)) {
    return pending;
  }
  try {
    const data = parseRobotGuildMilestonesClaimAll(value.receipt);

    if (data.claimed.length) {
      return {
        title,
        lines: [
          '已领取 ' + data.claimed.length + ' 档 · ' + data.claimed.map(item => '#' + item.id).join('、'),
          data.message,
          ...(data.partial ? ['部分领取，请核对剩余奖励。'] : [])
        ]
      };
    }
  } catch {
    return pending;
  }

  return pending;
}
