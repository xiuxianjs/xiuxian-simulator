import { observeBackendRequest } from './backend-availability';
import { notificationRequestContext, notificationRequestError, NotificationReceiptLookupUnavailableError } from './notification-error';
import { measureTransportStage } from '../../utils/transportTiming';
import axios from 'axios';
import { getAppConfig } from '@src/utils/appConfig';
import type { NotificationDelivery, NotificationTarget } from '@src/types/notification';
import { getNotificationBackendConfig, getWorkerBackendConfig } from './config';
import { backendConnectionPools } from './connection-pools';

/**
 * 服务端下发的通知归属：recipientUserId 是游戏内所属玩家，recipientBid 是其平台账号。
 * 机器人投递时以这两个字段为准，不再从事件载荷里推断接收人。
 * 二者缺失只可能来自尚未升级的服务端，此时调用方退回旧载荷字段。
 */
export type FlyMailDeliveryRouting = {
  scope: 'guild' | 'team' | 'master';
  administrator?: { userId: number; bid: string };
  messageId: number;
  members: { userId: number; bid: string }[];
  group?: NotificationTarget;
};

export type NotificationRelayEvent = {
  flymailRouting?: FlyMailDeliveryRouting;
  eventId: string;
  eventType: string;
  payload: unknown;
  deliveryAttempts: number;
  recipientUserId?: number;
  recipientBid?: string;
};

/** 投递结果由本层上报给服务端，类型与客户端投递状态机共用同一份定义。 */
export type { NotificationDelivery };

function relayClient() {
  const config = getNotificationBackendConfig();
  const context = notificationRequestContext(config.timeoutMs);

  const client = axios.create({
    ...backendConnectionPools,
    baseURL: config.url,
    timeout: config.timeoutMs,
    headers: config.headers,
    ...(config.channelMode ? { maxRedirects: 0 } : {})
  });

  return { client, context, config };
}
async function post<T>(path: string, body: unknown): Promise<T> {
  const { client, context, config } = relayClient();
  const endpoint = `${config.apiBase}/v1/internal/notification-relay${path}`;

  try {
    const headers: Record<string, string> = { 'X-Request-ID': context.requestId };

    if (path === '/subscription') {
      headers['X-Notification-View'] = 'delivery-v1';
    }
    const response = await observeBackendRequest(config, () => client.post<{ data: T }>(endpoint, body, { headers }));

    return response.data.data;
  } catch (error) {
    throw notificationRequestError(endpoint, error, context);
  }
}
export async function claimNotificationRelay(eventType: string, consumer: string, lane?: 'flymail' | 'standard'): Promise<NotificationRelayEvent | null> {
  const data = await post<{ event: NotificationRelayEvent | null }>('/claim', { eventType, consumer, ...(lane ? { lane } : {}) });

  return data.event;
}
export async function canDeliverNotificationRelay(eventId: string, consumer: string, playerId?: number): Promise<boolean> {
  const result = await post<{ allowed: boolean }>('/delivery-check', { eventId, consumer, playerId });

  if (typeof result?.allowed !== 'boolean') {
    throw new Error('通知投递校验回执不完整');
  }

  return result.allowed;
}

export async function beginNotificationRelayDelivery(eventId: string, consumer: string, playerId: number): Promise<string | null> {
  const result = await post<{ allowed: boolean; token?: string }>('/delivery-start', { eventId, consumer, playerId });

  if (result?.allowed === false) {
    return null;
  }
  if (result?.allowed !== true || typeof result.token !== 'string' || !/^[a-f0-9]{64}$/.test(result.token)) {
    throw new Error('通知发送凭据回执不完整');
  }

  return result.token;
}

export async function finishNotificationRelayDelivery(playerId: number, token: string): Promise<void> {
  await post('/delivery-finish', { playerId, token });
}

export async function acknowledgeNotificationRelay(eventId: string, consumer: string, delivery: NotificationDelivery): Promise<void> {
  const body = { eventId, consumer, delivery };

  try {
    await post('/ack', body);
  } catch (error) {
    if (!(error instanceof Error)) {
      throw error;
    }
    const { status, code } = error as Error & { status?: number; code?: string };
    const retryable =
      status === undefined ? ['ECONNABORTED', 'ETIMEDOUT', 'ECONNRESET', 'EPIPE', 'ERR_NETWORK'].includes(code ?? '') : [500, 502, 503, 504].includes(status);

    if (!retryable) {
      throw error;
    }
    await post('/ack', body);
  }
}
export async function retryNotificationRelay(eventId: string, consumer: string, error: unknown): Promise<void> {
  await post('/retry', {
    eventId,
    consumer,
    error: error instanceof Error ? error.message : String(error),
    ...(error instanceof NotificationReceiptLookupUnavailableError ? { receiptLookupUnavailable: true } : {})
  });
}
export async function archiveNotificationRelay(bid: string, key: string, data: unknown, playerId?: number): Promise<void> {
  await post('/archive', { bid, key, data, playerId });
}

/**
 * 登记平台地址及其所属玩家，供 Go 认领旧消息池时确定通知归属。
 * playerId 是机器人已解析出的游戏玩家 ID；未知时省略，服务端回退到账号匹配。
 */
export async function registerNotificationRecipient(
  uid?: string,
  cid?: string,
  playerId?: number,
  traceEvent?: Parameters<typeof measureTransportStage>[2]
): Promise<void> {
  if (!uid && !cid) {
    return;
  }
  const owner = Number.isSafeInteger(playerId) && (playerId as number) > 0 ? (playerId as number) : undefined;

  await measureTransportStage(
    'notification.recipient',
    () => post('/recipient', {
        botId: notificationBotId(),
        uid: uid ?? '',
        cid: cid ?? '',
        ...(owner === undefined ? {} : { playerId: owner })
      }),
    traceEvent
  );
}

const notificationBotId = (): string => {
  const config = getNotificationBackendConfig();

  return config.channelMode ? config.channelBotId : String(getAppConfig()?.botId ?? 'xiuxian');
};

export async function getLegacySentNotificationIDs(): Promise<Set<string>> {
  const data = await post<{ ids: unknown }>('/legacy-sent-ids', { botId: notificationBotId() });

  if (!data || !Array.isArray(data.ids) || data.ids.some(id => typeof id !== 'string')) {
    throw new Error('旧消息去重回执不完整');
  }

  return new Set(data.ids);
}

export async function markLegacyNotificationSent(messageId: string): Promise<void> {
  await post('/legacy-sent', { botId: notificationBotId(), messageId });
}

/** When Node owns the schedule, it triggers the same Go scanner the autonomous Worker uses. */
export async function scanLegacyNotificationPool(): Promise<void> {
  getWorkerBackendConfig();
  const { client, context, config } = relayClient();

  await observeBackendRequest(config, () => client.post(`${config.apiBase}/v1/internal/workers/push-message-relay/run`, {}, { headers: { 'X-Request-ID': context.requestId } })
  );
}

export type NotificationSubscriptionTarget = {
  platform: string;
  channelId: string;
  botId: string | null;
  targetScope: 'group' | 'channel';
  isEnabled: boolean;
};

export async function getNotificationSubscriptionTarget(playerId: number): Promise<NotificationSubscriptionTarget | null> {
  const data = await post<NotificationSubscriptionTarget | null>('/subscription', { playerId });

  if (data === null) {
    return null;
  }
  if (
    !data ||
    typeof data.platform !== 'string' ||
    typeof data.channelId !== 'string' ||
    !['group', 'channel'].includes(data.targetScope) ||
    typeof data.isEnabled !== 'boolean' ||
    (data.botId !== null && typeof data.botId !== 'string')
  ) {
    throw new Error('通知订阅目标数据不完整');
  }

  return data;
}

export async function recordNotificationSubscriptionDelivery(playerId: number, target: NotificationSubscriptionTarget, failure?: string): Promise<void> {
  // An older server may also return diagnostics. A receipt identifies only
  // the original destination so it cannot overwrite a changed subscription.
  const { platform, channelId, botId, targetScope } = target;

  await post('/subscription/receipt', { playerId, target: { platform, channelId, botId, targetScope }, failure: failure ?? null });
}
