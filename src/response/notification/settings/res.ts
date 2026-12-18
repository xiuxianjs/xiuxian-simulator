import { isRetiredActivityNotification } from '@src/notification/presentation';
import { onResponse, useEvent } from 'alemonjs';
import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { playerNotificationCategories, type NotificationCategory } from '@src/api/bot/notification-cache';
import { validateGroupSubscription } from '@src/api/bot/group-subscription-queries';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { getCommandErrorMessage } from '@src/utils/commandError';
import type { GameEvent } from '@src/types/event';

const pageSize = 4;
const footer = [[{ label: '我的设置', command: '/我的设置' }], [{ label: '返回通知列表', command: '/我的通知' }]];

function groupSection(event: GameEvent, inGroup: boolean, subscription: unknown): BubbleSection {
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
      lines: [group ? '状态：订阅已关闭' : '状态：尚未订阅'],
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

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').trim().match(/^[!！/#＃]?通知设置(?:\s+(?:(\d+)|(\S+)\s+(开启|关闭)))?$/u);

  if (!match) {
    return next();
  }

  const [, pageText, categoryArg, action] = match;
  const isPrivate = isPrivateEvent(e);
  const inGroup = !isPrivate && Boolean(e.ChannelId);
  const frame = { isPrivate, bid: e.UserId, title: '通知设置', footer };
  const sections: BubbleSection[] = [];
  let writePending = false;

  try {
    const overview = await runRobotBusiness(
      e,
      'settings.overview',
      { includeGroup: inGroup },
      (data, uid) => ({
        uid,
        subscription: (data as { subscription?: unknown } | null)?.subscription
      }),
      next
    );

    if (overview.handled) {
      return;
    }

    const visible = (categories: NotificationCategory[]) => categories.filter(item => !isRetiredActivityNotification(item.id));
    let categories = visible(await playerNotificationCategories(overview.data.uid));
    const category = categories.find(item => item.id === categoryArg || item.label === categoryArg);

    if (categoryArg && !category) {
      sections.push({ lines: ['状态：找不到该通知分类。可使用下方开关。'] });
    } else if (category) {
      const enabled = action === '开启';

      writePending = true;
      categories = visible(await playerNotificationCategories(overview.data.uid, category.id, enabled));
      writePending = false;
      const confirmed = categories.some(item => item.id === category.id && item.enabled === enabled);

      sections.push({
        lines: [confirmed ? `结果：${category.label}通知已${action}。` : '状态：设置结果待核对。可查看下方当前开关。']
      });
    }

    const total = Math.max(1, Math.ceil(categories.length / pageSize));
    const index = category ? categories.findIndex(item => item.id === category.id) : -1;
    const current = index >= 0 ? Math.floor(index / pageSize) + 1 : Math.min(total, Math.max(1, Number(pageText ?? 1)));

    sections.push(
      groupSection(e, inGroup, overview.data.subscription),
      { title: '个人通知', lines: ['说明：关闭某类个人推送后，仍可在通知列表查看记录。群公共通知由群管理设置控制。'] },
      ...(categories.length ? [] : [{ lines: ['状态：暂无可设置的通知分类。'] }]),
      ...categories.slice((current - 1) * pageSize, current * pageSize).map(item => {
        const action = item.enabled ? '关闭' : '开启';

        return {
          title: item.label,
          lines: [item.enabled ? '状态：已开启' : '状态：已关闭'],
          actions: [{ label: action, command: `/通知设置 ${item.id} ${action}`, autoEnter: false }]
        };
      })
    );
    await message.send(
      buildBubble({
        ...frame,
        sections,
        nav: total > 1 ? { current, total, command: '/通知设置 {page}', autoEnter: false } : undefined
      })
    );
  } catch (error) {
    await message.send(
      buildBubble({
        ...frame,
        sections: [
          {
            lines: [writePending ? '状态：设置结果待核对。' : '状态：' + getCommandErrorMessage(error)],
            actions: [{ label: '查看当前设置', command: '/通知设置' }]
          }
        ]
      })
    );
  }
});
