import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import axios from 'axios';
import { shutdownLogger } from 'alemonjs';
import { assertChannelRobotEvent, getBackendConfig, getNotificationBackendConfig } from '../src/api/bot/config';
import { claimNotificationRelay, getNotificationSubscriptionTarget, recordNotificationSubscriptionDelivery, getLegacySentNotificationIDs, registerNotificationRecipient, scanLegacyNotificationPool } from '../src/api/bot/notification-relay';
import { readPlatformDeliveryReceipt } from '../src/api/bot/notification-cache';
import { claimChatNotice, claimNextChatNotice, observeChatContacts } from '../src/api/bot/chat';
import { mockBackendConfig } from './backend-config-helper';

after(() => shutdownLogger());

test('ordinary notification transport retains Worker credentials', t => {
  mockBackendConfig(t, { api_url: 'https://offline.invalid', robot_auth_token: 'robot-only', worker_token: 'worker-only' });
  assert.deepEqual(getNotificationBackendConfig().headers, { 'X-Worker-Token': 'worker-only' });
  assert.equal(getBackendConfig().channelMode, false);
});

test('channel relay and cache use BOT_TOKEN and the configured AppID without Worker fallback', async t => {
  mockBackendConfig(t, { api_url: 'https://channel.invalid', channel_mode: true, robot_auth_token: 'merchant-token', worker_token: 'must-not-send' });
  const requests: { path: string; body: Record<string, unknown> }[] = [];
  t.mock.method(axios, 'create', config => {
    assert.deepEqual(config?.headers, { Authorization: 'Bearer merchant-token' });
    assert.equal(config?.maxRedirects, 0);
    return { post: async (path: string, body: Record<string, unknown>) => {
      requests.push({ path, body });
      return { data: path.includes('/internal/chat/') ? null : { data: path.endsWith('/claim') ? { event: null } : path.endsWith('/legacy-sent-ids') ? { ids: [] } : null } };
    } } as never;
  });
  assert.equal(await claimNotificationRelay('player.notification.dispatch', 'consumer'), null);
  assert.equal(await readPlatformDeliveryReceipt('event'), null);
  await getLegacySentNotificationIDs();
  await registerNotificationRecipient('native', undefined, 7);
  assert.equal(requests.find(row => row.path.endsWith('/legacy-sent-ids'))?.body.botId, '100017');
  assert.equal(requests.find(row => row.path.endsWith('/recipient'))?.body.botId, '100017');
  const count = requests.length;
  await assert.rejects(scanLegacyNotificationPool(), /尚未支持渠道/);
  assert.equal(requests.length, count);
  assert.equal(await claimChatNotice('100017'), null);
  assert.equal(requests.at(-1)?.path, '/api/v1/internal/chat/claim');
});

test('alternate API prefix is used for channel chat and notification relay', async t => {
  mockBackendConfig(t, { api_url: 'https://legacy.invalid', api_base_url: 'https://channel.invalid', api_base_path: '/channel-api', channel_mode: true, robot_auth_token: 'merchant-token' });
  const paths: string[] = [];
  t.mock.method(axios, 'create', config => {
    assert.equal(config?.baseURL, 'https://channel.invalid');
    return { post: async (path: string) => {
      paths.push(path);
      return { data: path.includes('/internal/chat/') ? null : { data: { event: null } } };
    } } as never;
  });
  await claimChatNotice('100017');
  await claimNotificationRelay('player.notification.dispatch', 'consumer');
  assert.deepEqual(paths, ['/channel-api/v1/internal/chat/claim', '/channel-api/v1/internal/notification-relay/claim']);
});

test('channel origin and platform event must belong to the configured robot', t => {
  mockBackendConfig(t, { api_url: 'https://channel.invalid', channel_mode: true, robot_auth_token: 'merchant-token' });
  assert.doesNotThrow(() => assertChannelRobotEvent({ Platform: 'qq-bot', BotId: '100017', Target: { BotId: '100017' } }));
  for (const event of [
    { Platform: 'qq-bot' },
    { Platform: 'qq-bot', BotId: '100018' },
    { Platform: 'qq-bot', BotId: '100017', Target: { BotId: '100018' } },
    { Platform: 'onebot', BotId: '100017' }
  ]) assert.throws(() => assertChannelRobotEvent(event), /不匹配/);
});

test('channel API accepts a non-loopback HTTP origin as api_url', t => {
  mockBackendConfig(t, { api_url: 'http://channel.invalid', channel_mode: true, robot_auth_token: 'merchant-token' });
  assert.equal(getNotificationBackendConfig().url, 'http://channel.invalid');
});

for (const url of ['ftp://channel.invalid', 'https://user:secret@channel.invalid', 'https://channel.invalid/api/v1', 'https://channel.invalid/?secret=value', 'https://channel.invalid/#fragment']) {
  test('channel transport rejects non-HTTP(S) or non-origin endpoint: ' + new URL(url).hostname, t => {
    mockBackendConfig(t, { api_url: url, channel_mode: true, robot_auth_token: 'merchant-token' });
    assert.throws(() => getBackendConfig(), /HTTP\(S\) origin/);
  });
}

for (const fields of [
  { channel_mode: 'true' },
  { channel_mode: true },
  { channel_mode: true, robot_auth_token: '' }
]) test('invalid channel credentials fail before requesting even when Worker token exists: ' + JSON.stringify(Object.keys(fields)), async t => {
  mockBackendConfig(t, { api_url: 'https://channel.invalid', worker_token: 'must-not-fallback', ...fields });
  t.mock.method(axios, 'create', () => { throw new Error('must not request'); });
  await assert.rejects(claimNotificationRelay('player.notification.dispatch', 'consumer'), /channel_mode|BOT_TOKEN/);
});


test('未获得框架 AppID 时忽略旧手填 ID，通知请求不会创建客户端', async t => {
  mockBackendConfig(t, { api_url: 'https://channel.invalid', channel_mode: true, robot_auth_token: 'merchant-token', channel_bot_id: '100017' }, { app_id: '' });
  t.mock.method(axios, 'create', () => { throw new Error('must not request'); });
  assert.equal(getBackendConfig().channelBotId, '');
  await assert.rejects(claimNotificationRelay('player.notification.dispatch', 'consumer'), /AppID 尚未就绪/);
});

test('通知超时保留实际请求编号与时间预算，不输出原始错误或自动重试', async t => {
  mockBackendConfig(t, { api_url: 'https://channel.invalid', channel_mode: true, robot_auth_token: 'private-merchant-token', worker_token: 'private-worker-token', api_timeout_ms: 10_000 });
  const ids: string[] = [];
  let calls = 0;
  t.mock.method(axios, 'create', config => {
    assert.equal(config?.timeout, 10_000);
    assert.deepEqual(config?.headers, { Authorization: 'Bearer private-merchant-token' });
    assert.equal(config?.maxRedirects, 0);
    return { post: async (_path: string, _body: unknown, options: { headers: Record<string, string> }) => {
      calls++;
      if (_path.endsWith('/contacts/observe')) {
        assert.deepEqual(Object.keys(options.headers), ['X-Request-ID', 'X-Chat-View']);
        assert.equal(options.headers['X-Chat-View'], 'observer-v1');
      } else {
        assert.deepEqual(Object.keys(options.headers), ['X-Request-ID']);
      }
      const id = options.headers['X-Request-ID'];
      assert.match(id, /^[0-9a-f-]{36}$/);
      ids.push(id);
      throw new axios.AxiosError('private-merchant-token private-worker-token RAW_DIAGNOSTIC', 'ECONNABORTED');
    } } as never;
  });
  const requests = [
    () => claimNotificationRelay('player.notification.dispatch', 'consumer'),
    () => readPlatformDeliveryReceipt('event'),
    () => claimNextChatNotice('100017'),
    () => observeChatContacts([])
  ];
  for (const request of requests) {
    const before = calls;
    await assert.rejects(request, error => {
      assert.ok(error instanceof Error);
      const details = error as Error & { requestId: string; code: string; elapsedMs: number; timeoutMs: number };
      assert.equal(details.requestId, ids.at(-1));
      assert.equal(details.code, 'ECONNABORTED');
      assert.equal(details.timeoutMs, 10_000);
      assert.ok(details.elapsedMs >= 0);
      assert.match(details.message, /requestId=[0-9a-f-]+ elapsedMs=\d+ timeoutMs=10000/);
      assert.doesNotMatch(details.message, /private-merchant-token|private-worker-token|RAW_DIAGNOSTIC/);
      return true;
    });
    assert.equal(calls, before + 1);
  }
  assert.equal(new Set(ids).size, requests.length);
});

test('subscription delivery uses routing fields and sends no historical diagnostics', async t => {
  mockBackendConfig(t, { api_url: 'https://offline.invalid', worker_token: 'worker-only', robot_auth_token: 'robot-only' });
  const route = { platform: 'qq-bot', channelId: 'group-1', botId: null, targetScope: 'group' };
  const target = { ...route, isEnabled: true };
  let response: unknown = target;
  let receipts = 0;

  t.mock.method(axios, 'create', () => ({
    async post(path: string, body: unknown, options: { headers: Record<string, string> }) {
      if (path.endsWith('/subscription')) {
        assert.equal(options.headers['X-Notification-View'], 'delivery-v1');
        return { data: { data: response } };
      }
      assert.ok(path.endsWith('/subscription/receipt'));
      assert.equal(options.headers['X-Notification-View'], undefined);
      assert.deepEqual(body, { playerId: 1, target: route, failure: 'failed' });
      receipts++;
      return { data: { data: { ok: true } } };
    }
  } as never));
  assert.deepEqual(await getNotificationSubscriptionTarget(1), target);
  response = { ...target, failureCount: 3, lastError: 'previous error', lastDeliveryAt: null };
  const legacy = await getNotificationSubscriptionTarget(1);
  assert.ok(legacy);
  await recordNotificationSubscriptionDelivery(1, legacy, 'failed');
  assert.equal(receipts, 1);
  response = { ...target, botId: 123 };
  await assert.rejects(getNotificationSubscriptionTarget(1), /通知订阅目标数据不完整/);
  response = null;
  assert.equal(await getNotificationSubscriptionTarget(1), null);
});
