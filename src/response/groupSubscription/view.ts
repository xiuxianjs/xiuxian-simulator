import { validateGroupSubscription } from '@src/api/bot/group-subscription-queries';
import type { BubbleSection } from '@src/response/presentation';
import type { GameEvent } from '@src/types/event';

export function groupSection(event: GameEvent, inGroup: boolean, subscription: unknown): BubbleSection {
  const title = '群通知订阅';

  if (!inGroup) {
    return { title, lines: ['说明：在接收通知的群内查看和管理群订阅。'] };
  }

  let group;

  try {
    group = validateGroupSubscription(subscription);
  } catch {
    return { title, lines: ['状态：群订阅暂时无法读取。'] };
  }

  if (!group?.isEnabled) {
    return {
      title,
      lines: [group ? '状态：订阅已关闭' : '状态：尚未订阅', '投递：群订阅未启用'],
      actions: [{ label: '开启本群订阅', command: '/开启群订阅' }]
    };
  }

  const scope = event.Target?.scope === 'channel' || event.SpaceId?.startsWith('GUILD:') ? 'channel' : 'group';
  const currentGroup =
    group.platform === event.Platform &&
    group.channelId === String(event.ChannelId) &&
    group.targetScope === scope &&
    (!group.botId || group.botId === event.BotId);
  const state = group.channelState;
  const delivery =
    state?.state === 'blocked'
      ? '平台主动通知受限，订阅仍保留'
      : state?.retryAt && state.retryAt > Date.now()
        ? '等待重试'
        : state?.state === 'allowed'
          ? '最近一次检查可用'
          : '平台权限尚未确认';

  return {
    title,
    lines: [
      currentGroup ? '状态：已订阅本群' : '状态：已订阅其他群',
      '投递：' + delivery,
      ...(group.failureCount > 0 ? [`次数：最近连续失败 ${group.failureCount} 次`] : [])
    ],
    actions: [...(currentGroup ? [] : [{ label: '切换至本群', command: '/开启群订阅' }]), { label: '关闭群订阅', command: '/关闭群订阅' }]
  };
}
