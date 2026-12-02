import { assertCommandBudget } from '@src/utils/commandPrefix';
import { getNotificationBackendConfig } from '@src/api/bot/config';
import { bufferFlyMailSend } from './flymailBuffer';
import { platformObservationOutbox } from './platformObservationOutbox';
import { NotificationDeliveryUncertainError } from '@src/types/notification';
import { measureTransportStage } from '@src/utils/transportTiming';
import { logger, MessageDirect, Ok, useGuild, type Events, type GuildBotState } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import { createHash } from 'crypto';
import type { NotificationChannel, NotificationTarget, PermissionState } from '@src/types/notification';
import {
  type NotificationGroupSnapshot,
  readPlatformAvailability,
  readPlatformDestinationState,
  readNotificationGroupSnapshot,
  refreshNotificationGroupSnapshot,
  acquirePlatformPermissionProbe,
  compareAndSetPlatformPermission,
  readPlatformPermission,
  readPlatformPrivateTarget,
  recordPlatformPermissionFailure,
  rememberPlatformPrivateTarget
} from '@src/api/bot/notification-cache';

type NotificationContextEvent = GameEvent | Events['notice.create' | 'private.notice.create' | 'private.friend.add' | 'private.friend.remove'];

// 查询缓存/限流时间，不是游戏冷却；明确的平台权限事件持续保留。
export const PERMISSION_TTL_SECONDS = 300;
export const CHANNEL_RETRY_SECONDS = 30;
const REQUEST_TIMEOUT_MS = 30_000;

export const notificationTargetKey = (target: NotificationTarget): string => createHash('sha256')
    .update(JSON.stringify([target.platform, target.BotId ?? '', target.scope, target.targetId]))
    .digest('hex');

const rawStates = new WeakMap<PermissionState, string>();

export async function withNotificationTimeout<T>(dispatch: () => Promise<T>, timeout = REQUEST_TIMEOUT_MS): Promise<T> {
  let timer: NodeJS.Timeout | undefined;

  try {
    return await Promise.race([
      dispatch(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('通知平台请求超时')), timeout);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function assertNotificationReceipt(results: unknown): void {
  if (!Array.isArray(results) || results.length === 0 || results.some(result => result?.code !== Ok)) {
    if (!Array.isArray(results) || results.length === 0 || results.some(result => typeof result?.code !== typeof Ok || result?.code === Ok)) {
      throw new NotificationDeliveryUncertainError(`通知平台回执缺失或部分成功: ${JSON.stringify(results ?? null)?.slice(0, 2000)}`);
    }
    // QQ 错误码在 Result.data 中，保留用于诊断；undefined/空数组都不是成功回执。
    throw new Error(`通知投递失败: ${JSON.stringify(results ?? null)?.slice(0, 2000)}`);
  }
}

export async function readNotificationChannel(target: NotificationTarget): Promise<PermissionState | null> {
  return rememberPermission(await readPlatformPermission(target));
}

function rememberPermission({ state, raw }: { state: PermissionState | null; raw: string }): PermissionState | null {
  if (state) {
    rawStates.set(state, raw);
  }

  return state;
}

// 查询/发送进行期间收到的平台权限事件优先；旧请求不能覆盖新事件。
async function compareAndSetState(target: NotificationTarget, previous: string | null, value: PermissionState, ttl: number, includeCurrent = false) {
  return await compareAndSetPlatformPermission(target, previous ?? '', value, ttl, includeCurrent);
}

const groupSnapshots = new Map<string, { data: GuildBotState; updatedAt: number }>();

type ProbeResult = { state: PermissionState | null; acquired: boolean };
const probes = new Map<string, Promise<ProbeResult>>();
const botProbeDeadlines = new Map<string, number>();
const botProbeAcquisitions = new Map<string, ReturnType<typeof acquirePlatformPermissionProbe>>();

async function acquireNotificationPermissionProbe(target: NotificationTarget, botKey: string) {
  const started = performance.now();
  const receipt = await acquirePlatformPermissionProbe(target);
  const { botRetryAfterMs } = receipt;

  // 从发出请求时计时，避免请求耗时延长 Redis 冷却。
  if (typeof botRetryAfterMs === 'number' && botRetryAfterMs > 0 && botRetryAfterMs <= 60_000 && started + botRetryAfterMs > performance.now()) {
    if (botProbeDeadlines.size >= 256 && !botProbeDeadlines.has(botKey)) {
      const oldest = botProbeDeadlines.keys().next().value;

      if (oldest !== undefined) {
        botProbeDeadlines.delete(oldest);
      }
    }
    botProbeDeadlines.set(botKey, started + botRetryAfterMs);
  }

  return receipt;
}

async function queryNotificationPermission(target: NotificationTarget): Promise<PermissionState['state']> {
  const key = notificationTargetKey(target);
  let state: PermissionState['state'] = 'unknown';

  groupSnapshots.delete(key);

  try {
    const [guild] = useGuild({ Platform: target.platform, BotId: target.BotId, Target: target });
    const result = await withNotificationTimeout(() => guild.botInfo(), 10_000);

    if (result.code === Ok && result.data) {
      // 有限本地展示缓存；进程未观测到的字段明确显示未知。
      if (groupSnapshots.size >= 1000) {
        const oldest = groupSnapshots.keys().next().value;

        if (oldest) {
          groupSnapshots.delete(oldest);
        }
      }
      groupSnapshots.set(key, { data: result.data, updatedAt: Date.now() });
    }
    if (result.code === Ok && typeof result.data?.allowsProactiveMessages === 'boolean') {
      state = result.data.allowsProactiveMessages ? 'allowed' : 'blocked';
    } else {
      logger.warn('通知群权限无法确认', { target, result });
    }
  } catch (error) {
    logger.warn('通知群权限查询失败', { target, error });
  }

  return state;
}

export class NotificationProbeDeferredError extends Error {}

export async function refreshNotificationPermission(
  target: NotificationTarget,
  afterFailure = false,
  deferOnCooldown = false,
  snapshot?: PermissionState | null
): Promise<PermissionState | null> {
  const read = () => (snapshot === undefined ? readNotificationChannel(target) : Promise.resolve(snapshot));

  if (target.platform !== 'qq-bot' || target.scope !== 'group') {
    return await read();
  }
  if (!target.BotId?.trim()) {
    throw new Error('QQ 权限查询缺少机器人 BotId');
  }
  let cached: PermissionState | null = null;

  if (!afterFailure) {
    cached = await read();
    if (cached && cached.state !== 'unknown') {
      return cached;
    }
  }
  const backend = getNotificationBackendConfig();
  const botKey = JSON.stringify([backend.notificationQueueScope, backend.scope, target.platform, target.BotId]);
  const key = JSON.stringify([botKey, notificationTargetKey(target)]);
  const acquiring = botProbeAcquisitions.get(botKey);

  if (!afterFailure && acquiring && !probes.has(key) && (botProbeDeadlines.get(botKey) ?? 0) <= performance.now()) {
    // 其他群只等待 Redis 的限流回执。失败或旧回执没有剩余时间时仍可申请。
    await acquiring.catch(() => undefined);
  }
  const deadline = botProbeDeadlines.get(botKey);

  if (deadline !== undefined) {
    if (deadline <= performance.now()) {
      botProbeDeadlines.delete(botKey);
    } else if (!afterFailure) {
      if (deferOnCooldown) {
        throw new NotificationProbeDeferredError('机器人权限查询冷却中');
      }

      return cached;
    }
  }
  const probe = async (): Promise<ProbeResult> => {
    const acquisition = acquireNotificationPermissionProbe(target, botKey);
    const tracksAcquisition = !afterFailure && !botProbeAcquisitions.has(botKey);

    if (tracksAcquisition) {
      botProbeAcquisitions.set(botKey, acquisition);
    }
    const {
      previous,
      acquired,
      state: current
    } = await acquisition.finally(() => {
      if (tracksAcquisition) {
        botProbeAcquisitions.delete(botKey);
      }
    });

    if (!acquired) {
      const state = current === undefined ? await readNotificationChannel(target) : rememberPermission({ state: current, raw: previous });

      return { state, acquired: false };
    }
    const state = await queryNotificationPermission(target);

    const updated = await compareAndSetState(
      target,
      previous,
      { state, source: 'query', updatedAt: Date.now() },
      state === 'unknown' ? 60 : PERMISSION_TTL_SECONDS,
      true
    );
    const confirmed =
      updated?.state === undefined || typeof updated.raw !== 'string'
        ? await readNotificationChannel(target)
        : rememberPermission({ state: updated.state, raw: updated.raw });

    return { state: confirmed, acquired: true };
  };
  let pending = probes.get(key);

  if (!pending) {
    pending = probe();
    probes.set(key, pending);
  }
  let result: ProbeResult;

  try {
    result = await pending;
  } finally {
    if (probes.get(key) === pending) {
      probes.delete(key);
    }
  }
  // 只共享探测事实；每个调用者独立决定冷却时返回缓存还是延期。
  if (!result.acquired && deferOnCooldown && (!result.state || result.state.state === 'unknown' || afterFailure)) {
    throw new NotificationProbeDeferredError('机器人权限查询冷却中');
  }

  return result.state;
}

// 管理权限只能使用实际查询到的角色；冷却期间缺少快照时明确失败。
export async function readNotificationBotRole(target: NotificationTarget): Promise<GuildBotState['role'] | undefined> {
  const key = notificationTargetKey(target);
  const cached = groupSnapshots.get(key);

  if (cached && Date.now() - cached.updatedAt < PERMISSION_TTL_SECONDS * 1000) {
    return cached.data.role;
  }
  await refreshNotificationPermission(target, true, true);
  const snapshot = groupSnapshots.get(key);

  return snapshot && Date.now() - snapshot.updatedAt < PERMISSION_TTL_SECONDS * 1000 ? snapshot.data.role : undefined;
}

export async function readNotificationDestinationPermission(
  target: NotificationTarget,
  refresh?: { deferOnCooldown: boolean }
): Promise<PermissionState | null> {
  const { availability, permission } = await readPlatformDestinationState(target);

  if (availability?.available === false) {
    return { state: 'blocked', source: 'event', updatedAt: availability.updatedAt };
  }
  const snapshot = permission ? rememberPermission(permission) : undefined;

  if (refresh) {
    return await refreshNotificationPermission(target, false, refresh.deferOnCooldown, snapshot);
  }

  return snapshot === undefined ? await readNotificationChannel(target) : snapshot;
}

export const notificationChannel: NotificationChannel = {
  read: readNotificationDestinationPermission,
  async refreshAfterFailure(target) {
    const availability = await readPlatformAvailability(target);

    if (availability?.available === false) {
      return { state: 'blocked', source: 'event', updatedAt: availability.updatedAt };
    }

    return await refreshNotificationPermission(target, true);
  },
  async recordFailure(target) {
    await recordPlatformPermissionFailure(target);
  },
  async send(target, data, previous) {
    const prepare = async () => {
      if (process.env.login && process.env.login !== target.platform) {
        throw new Error(`通知目标平台与当前适配器不一致: ${target.platform}`);
      }
      const current = await notificationChannel.read(target);

      if (current?.state === 'blocked') {
        throw new Error('通知通道已关闭或失效');
      }
    };

    return await bufferFlyMailSend(target, data, content => sendNotificationNow(target, content, previous), prepare);
  }
};

async function sendNotificationNow(
  target: NotificationTarget,
  data: Parameters<NotificationChannel['send']>[1],
  previous: PermissionState | null
): Promise<void> {
  assertCommandBudget(data);
  const direct = MessageDirect.create();
  const result = await measureTransportStage('notification.platform.send', () => withNotificationTimeout(() => {
      if (target.platform === 'qq-bot') {
        return direct.sendToTarget({ target, format: data });
      }
      if (target.platform === 'onebot') {
        return target.scope === 'group'
          ? direct.sendToChannel({ SpaceId: target.targetId, BotId: target.BotId, format: data })
          : direct.sendToUser({ OpenID: target.targetId, BotId: target.BotId, format: data });
      }
      throw new Error(`不支持的通知平台: ${target.platform}`);
    })
  ).catch(error => {
    throw new NotificationDeliveryUncertainError('通知平台发送结果不确定', { cause: error });
  });

  assertNotificationReceipt(result);
  // 平台已确认发送成功，缓存写入失败不应把已发送事件变为失败重发。
  await compareAndSetState(
    target,
    previous ? (rawStates.get(previous) ?? JSON.stringify(previous)) : null,
    { state: 'allowed', source: 'receipt', updatedAt: Date.now() },
    PERMISSION_TTL_SECONDS
  ).catch(error => logger.error('通知成功状态缓存失败', error));
}

/** 保存真正出现过的私聊地址，避免将 QQ member_openid 当作 user_openid。 */
export async function rememberNotificationTarget(event: NotificationContextEvent): Promise<void> {
  const target = event.Target;
  const platform = String(event.Platform);
  const botId = target?.BotId ?? event.BotId;
  const isPrivate = event.IsPrivate ?? ('isPrivate' in event && event.isPrivate);
  let privateTarget: NotificationTarget | undefined;

  if (target && ['c2c', 'direct'].includes(target.scope)) {
    privateTarget = { ...target, platform, BotId: botId };
  } else if ('DirectUserId' in event && event.DirectUserId) {
    privateTarget = { platform, BotId: botId, scope: 'c2c', targetId: String(event.DirectUserId) };
  } else if (isPrivate && 'UserId' in event && event.UserId && platform === 'onebot') {
    privateTarget = { platform, BotId: botId, scope: 'c2c', targetId: event.UserId };
  }
  if (privateTarget && 'UserId' in event && event.UserId) {
    const occurredAt = event.OccurredAt;

    if (occurredAt !== undefined && Number.isSafeInteger(occurredAt) && occurredAt > 0) {
      await platformObservationOutbox.recordPrivateTarget(platform, event.UserId, privateTarget, occurredAt);
    } else {
      await rememberPlatformPrivateTarget(platform, event.UserId, privateTarget);
    }
  }
}

export async function getNotificationPrivateTarget(platform: string, bid: string, botId?: string): Promise<NotificationTarget | null> {
  return await readPlatformPrivateTarget(platform, bid, botId);
}

export async function handleNotificationPermissionEvent(event: NotificationContextEvent): Promise<void> {
  if (event.Platform !== 'qq-bot' || event.Notice?.type !== 'message-permission' || !event.Target) {
    return;
  }
  const target: NotificationTarget = { ...event.Target, platform: event.Platform, BotId: event.Target.BotId ?? event.BotId };

  const occurredAt = event.OccurredAt;
  const observedOnly = !Number.isSafeInteger(occurredAt) || (occurredAt ?? 0) <= 0;

  await platformObservationOutbox.recordPermission(target, event.Notice.enabled, observedOnly ? Date.now() : occurredAt!, observedOnly);
  await rememberNotificationTarget(event);
}

export async function describeNotificationGroup(target: NotificationTarget, memberId: string, supplied?: NotificationGroupSnapshot | null): Promise<string[]> {
  if (target.platform !== 'qq-bot' || target.scope !== 'group') {
    return [];
  }
  let overview =
    supplied === undefined
      ? await readNotificationGroupSnapshot(target, memberId, true)
      : (supplied ?? { permission: null, availability: null, member: null, previous: '', acquired: false });

  if (supplied === undefined && overview.acquired) {
    const state = await queryNotificationPermission(target);

    overview = await refreshNotificationGroupSnapshot(
      target,
      memberId,
      overview.previous,
      { state, source: 'query', updatedAt: Date.now() },
      state === 'unknown' ? 60 : PERMISSION_TTL_SECONDS
    );
  }
  const { permission, availability, member } = overview;
  const snapshot = groupSnapshots.get(notificationTargetKey(target));
  const data = snapshot && Date.now() - snapshot.updatedAt < PERMISSION_TTL_SECONDS * 1000 ? snapshot.data : undefined;
  const modes: Record<string, string> = { all: '全部消息', only_mention: '仅接收 @ 机器人的消息', mention_and_context: '@ 及相关上下文消息' };
  const roles: Record<string, string> = { admin: '管理员', owner: '群主', member: '普通成员' };
  const lines = [
    `群主动推送：${permission?.state === 'allowed' ? '已允许（最近状态）' : permission?.state === 'blocked' ? '已关闭' : '暂时无法确认'}`,
    `消息接收模式：${modes[data?.receiveMode ?? ''] ?? '暂时无法确认'}`,
    `机器人角色：${roles[data?.role ?? ''] ?? '暂时无法确认'}`
  ];

  if (availability?.available === false) {
    lines.push('机器人已离开该群，群投递暂停。');
  }
  if (member?.available === false) {
    lines.push('已记录你离开该群，原群投递暂停。');
  }
  if (data?.receiveMode === 'only_mention' || data?.receiveMode === 'mention_and_context') {
    lines.push('发送指令前请先 @ 机器人。');
  }

  return lines;
}
