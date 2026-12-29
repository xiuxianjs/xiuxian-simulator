import { observeBackendRequest } from './backend-availability';
import { notificationRequestContext, notificationRequestError } from './notification-error';
import axios from 'axios';
import { getBackendConfig, getNotificationBackendConfig, getWorkerBackendConfig } from './config';
import { backendConnectionPools } from './connection-pools';

export type ChatClaim = {
  scope?: 'c2c' | 'group';
  noticeId: string;
  contactId: number;
  botId: string;
  openId: string;
  token: string;
  content: string;
  mode: 'wakeup' | 'proactive';
};
export type ChatReceipt = Pick<ChatClaim, 'noticeId' | 'contactId' | 'botId' | 'token'> & {
  status: 'sent' | 'failed' | 'unknown' | 'skipped' | 'not_sent';
  messageId: string;
  error: string;
  platformCode?: number;
};

async function post<T>(path: string, data: unknown): Promise<T> {
  const channel = getBackendConfig().channelMode;
  const config = channel ? getNotificationBackendConfig() : getWorkerBackendConfig();

  if (!config.url || (!channel && !config.workerToken)) {
    throw new Error('消息管理 API 未配置');
  }
  const endpoint = `${config.apiBase}/v1/internal/chat/${path}`;
  const headers = channel ? { Authorization: `Bearer ${config.robotAuthToken}` } : { 'X-Worker-Token': config.workerToken };
  const context = notificationRequestContext(config.timeoutMs);

  try {
    const client = axios.create({
      ...backendConnectionPools,
      baseURL: config.url,
      timeout: config.timeoutMs,
      headers,
      ...(channel ? { maxRedirects: 0 } : {})
    });
    const requestHeaders: Record<string, string> = { 'X-Request-ID': context.requestId };

    if (path === 'contacts/observe') {
      requestHeaders['X-Chat-View'] = 'observer-v1';
    }
    const response = await observeBackendRequest(config, () => client.post<T>(endpoint, data, { headers: requestHeaders }));

    return response.data;
  } catch (error) {
    throw notificationRequestError(endpoint, error, context);
  }
}

export const rememberChatContact = (botId: string, openId: string, bid: string) => post('contact', { botId, openId, bid });
export const claimChatNotice = (botId: string) => post<ChatClaim | null>('claim', { botId });
export type ChatScope = 'c2c' | 'group';
export const claimNextChatNotice = (botId: string, scope: ChatScope = 'c2c') => post<{ claim: ChatClaim | null; pending: boolean; retryAfterMs?: number }>('claim-next', { botId, scopes: [scope] });
export const finishChatNotice = (receipt: ChatReceipt) => post('receipt', receipt);

export type ChatContact = { botId: string; openId: string; relationState: 0 | 1 | 2 | 3; relationAt: number; groupSeen: boolean; enabled: boolean };
export type ChatContactObservation = {
  botId: string;
  openId: string;
  bid: string;
  kind: 'group' | 'private' | 'removed' | 'group_leave' | 'group_join' | 'group_exit' | 'group_allow' | 'group_block';
  groupId?: string;
  memberId?: string;
  aliasId?: string;
  timeUnknown?: boolean;
  occurredAt: number;
  groupSeen: boolean;
};
export type ChatGroup = {
  id: number;
  botId: string;
  groupId: string;
  name: string;
  state: 0 | 1 | 3;
  enabled: boolean;
  permission: string;
  presenceAt: number;
  lastSeenAt: number;
  relationUnknown: boolean;
};
// Keep the durable outbox unchanged. The server derives group visibility from
// membership and defaults an absent memberId to openId except for alias evidence.
export const observeChatContacts = (items: ChatContactObservation[]) => post<{ items: ChatContact[]; groups?: ChatGroup[] }>('contacts/observe', {
  items: items.map(({ botId, openId, bid, kind, occurredAt, groupId, memberId, aliasId, timeUnknown }) => ({
    botId,
    openId,
    bid,
    kind,
    occurredAt,
    groupId,
    memberId: !aliasId && memberId === openId ? undefined : memberId,
    aliasId,
    timeUnknown: timeUnknown === false ? undefined : timeUnknown
  }))
});
