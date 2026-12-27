export const routine = { label: '一键日常', command: '/一键日常' };
const included = new Set([routine.command, '/签到', '/一键打理灵田', '/一键领取活跃奖励', '/一键领取宗门活跃奖励', '/新人任务领取 全部']);

export function partOfRoutine(command: string) {
  return included.has(command);
}
