import { hasPublicNavigation } from '@src/utils/publicNavigation';
import { Format, type DataEnums } from 'alemonjs';
import { NotificationDeliveryUncertainError, NotificationDeliveryPendingError } from '@src/types/notification';
import { filterFeatureFormat, presentationCommandFilter } from '@src/utils/featureVisibility';
import { FormatGui } from '@src/utils/messageHelper';
import type { NotificationChannel, NotificationDelivery, NotificationTarget } from '@src/types/notification';

export type { NotificationChannel, NotificationDelivery, NotificationTarget, PermissionState } from '@src/types/notification';

/** 订阅是玩家意愿，权限是通道状态；任何投递失败都不改变玩家订阅。 */
export async function deliverNotification(
  input: {
    /** 唯一的群投放点；没有订阅群就不向任何群投递。 */
    group?: NotificationTarget | null;
    privateTarget?: NotificationTarget | null | (() => Promise<NotificationTarget | null>);
    data: DataEnums[];
    mention?: string;
    recipientBid?: string;
    enabled: boolean;
    /** 飞信明确发送失败时继续尝试私聊；私聊也失败则只留站内记录。 */
    fallbackOnFailure?: boolean;
  },
  channel: NotificationChannel,
  now = Date.now
): Promise<NotificationDelivery> {
  if (!input.enabled) {
    return { route: 'history', reason: 'proactive_disabled' };
  }

  const recipientBid = input.recipientBid ?? input.mention;
  let payload = input.data;

  if (hasPublicNavigation(payload)) {
    const allowed = await presentationCommandFilter(recipientBid ? { UserId: recipientBid } : undefined);
    const format = Format.create();

    format.value.push(...payload);
    payload = filterFeatureFormat(format, allowed, false).value;
  }
  const tryTarget = async (target: NotificationTarget, data: DataEnums[]): Promise<boolean> => {
    const cached = await channel.read(target);

    if (cached?.state === 'blocked') {
      return false;
    }
    if (cached?.retryAt && cached.retryAt > now()) {
      if (input.fallbackOnFailure) {
        return false;
      }
      throw new Error('通知通道暂时冷却，等待重试');
    }
    try {
      await channel.send(target, data, cached);

      return true;
    } catch (error) {
      if (error instanceof NotificationDeliveryPendingError) {
        throw error;
      }
      if (error instanceof NotificationDeliveryUncertainError) {
        await channel.recordFailure(target);
        throw error;
      }
      // 仅在真实发送失败后刷新群状态。查询失败/不支持不能视为无权限。
      const state = await channel.refreshAfterFailure(target);

      if (state?.state === 'blocked') {
        return false;
      }
      await channel.recordFailure(target);
      if (input.fallbackOnFailure) {
        return false;
      }
      throw error;
    }
  };

  const seen = new Set<string>();
  const tryGroup = async (target: NotificationTarget) => {
    const key = JSON.stringify([target.platform, target.BotId ?? '', target.scope, target.targetId]);

    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    const data = input.mention ? FormatGui({ bid: input.mention, content: payload, bar: false }).format.value : payload;

    return await tryTarget(target, data);
  };

  // 两个候选按固定顺序尝试：订阅群 → 私聊。没有订阅群时没有任何群候选。
  if (input.group && (await tryGroup(input.group))) {
    return { route: 'group', reason: 'sent' };
  }
  const privateTarget = typeof input.privateTarget === 'function' ? await input.privateTarget() : input.privateTarget;

  if (privateTarget) {
    const data = input.mention ? FormatGui({ isPrivate: true, bid: input.mention, content: payload, bar: false }).format.value : payload;

    if (await tryTarget(privateTarget, data)) {
      return { route: 'private', reason: 'sent' };
    }

    return { route: 'history', reason: 'permission_blocked' };
  }

  // 订阅群不可用且没有已知私聊地址时，只能留在站内记录。
  return { route: 'history', reason: seen.size > 0 ? 'permission_blocked' : 'no_private_target' };
}

/** 仅显式带范围的旧标识可转换，QQ 群成员 ID 不推断为 C2C ID。 */
export function legacyNotificationTarget(id: string, kind: 'group' | 'private', platform: string, botId?: string): NotificationTarget | null {
  const match = id.match(/^(GROUP|GUILD|C2C|DIRECT):(.+)$/);
  const scopes = { GROUP: 'group', GUILD: 'channel', C2C: 'c2c', DIRECT: 'direct' } as const;

  if (match) {
    return { platform, scope: scopes[match[1] as keyof typeof scopes], targetId: match[2], BotId: botId };
  }
  if (!id || !['qq-bot', 'onebot'].includes(platform)) {
    return null;
  }
  if (platform === 'qq-bot' && kind === 'private') {
    return null;
  }

  return { platform, scope: kind === 'group' ? 'group' : 'c2c', targetId: id, BotId: botId };
}
