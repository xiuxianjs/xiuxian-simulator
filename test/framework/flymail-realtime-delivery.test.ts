import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import axios from 'axios';
import { createResult, onResponse, ResultCode, shutdownLogger } from 'alemonjs';
import { createTestApp, inspectMessage } from 'alemonjs/testing';
import { startNotificationStream, stopNotificationStream } from '../../src/notification/stream';

after(() => shutdownLogger());

test('SSE 飞信按固定窗口推送，普通消息认领阻塞时也不等待，成功回执后才 ack', async t => {
  // 与批量测试使用相同的事件编号，回执库必须独立。
  const cwd = process.cwd();
  const directory = await mkdtemp(join(tmpdir(), 'flymail-sse-'));
  process.chdir(directory);
  t.after(async () => {
    process.chdir(cwd);
    await rm(directory, { recursive: true, force: true });
  });
  const originalLogin = process.env.login;
  process.env.login = 'qq-bot';
  t.after(() => {
    stopNotificationStream();
    if (originalLogin === undefined) delete process.env.login;
    else process.env.login = originalLogin;
  });
  const app = createTestApp({ config: { 'qq-bot': { app_id: '123' }, 'xiuxian-game': { backend: { api_url: 'http://offline.invalid', worker_token: 'offline-token' } } } });
  t.after(() => app.dispose());
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const turn = () => new Promise<void>(resolve => setImmediate(resolve));
  const standardEntered = Promise.withResolvers<void>();
  const standardRelease = Promise.withResolvers<void>();
  const flymailClaimed = Promise.withResolvers<void>();
  const sending = Promise.withResolvers<void>();
  const platformReceipt = Promise.withResolvers<void>();
  const ack = Promise.withResolvers<void>();
  let released = false, pending = false, hasReceipt = false, sendCount = 0;
  const receipts: unknown[] = [];
  const encoder = new TextEncoder();
  let stream!: ReadableStreamDefaultController<Uint8Array>;
  t.mock.method(globalThis, 'fetch', async (_url: unknown, options: RequestInit) => new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      stream = controller;
      controller.enqueue(encoder.encode('event: stream.ready\ndata: {}\n\n'));
      options.signal?.addEventListener('abort', () => controller.close(), { once: true });
    }
  }), { headers: { 'Content-Type': 'text/event-stream' } }));
  t.mock.method(axios, 'create', () => ({ async post(path: string, body: Record<string, unknown>) {
    let data: unknown = null;
    if (path.endsWith('/claim-next')) return { data: { claim: null, pending: false } };
    if (path.endsWith('/community/claim')) return { data: { data: null } };
    if (path.endsWith('/claim')) {
      if (body.eventType === 'platform.message.dispatch') { standardEntered.resolve(); await standardRelease.promise; }
      if (body.lane === 'flymail' && pending) {
        pending = false;
        flymailClaimed.resolve();
        data = { event: { eventId: 'flymail.message:9:received:7', recipientUserId: 7, recipientBid: 'recipient', payload: {
          version: 1, recipientUserId: 7, source: 'flymail.message.received', data: [{ type: 'Text', value: '实时飞信内容' }],
          flymail: { contentReviewed: true, scope: 'friend', messageId: 9, conversationId: 41, senderUid: 2,
            senderName: '道友', content: '实时飞信内容', createdAt: '2026-10-20T09:00:00+08:00' }
        } } };
      } else data = { event: null };
    } else if (path.endsWith('/ack')) {
      assert.equal(hasReceipt, true, '平台成功回执前不能 ack');
      receipts.push(body.delivery);
      ack.resolve();
    } else if (path.endsWith('/retry')) throw new Error(String(body.error));
    else if (path.endsWith('/legacy-sent-ids')) throw new Error('飞信不得等待旧消息池快照');
    else if (path.endsWith('/player/categories')) data = { enabled: true };
    else if (path.endsWith('/delivery-start')) data = { allowed: true, token: 'a'.repeat(64) };
    else if (path.endsWith('/delivery-finish')) data = { ok: true };
    else if (path.endsWith('/subscription')) data = { platform: 'qq-bot', channelId: 'flymail-group', botId: 'bot', targetScope: 'group', isEnabled: true, failureCount: 0, lastDeliveryAt: null, lastError: null };
    else if (path.endsWith('/private-target/read')) data = { platform: 'qq-bot', scope: 'c2c', targetId: 'private-recipient', BotId: 'bot' };
    else if (path.endsWith('/availability/read')) data = { available: true, updatedAt: 1 };
    else if (path.endsWith('/permission/read')) data = { state: { state: 'allowed', source: 'event', updatedAt: 1 }, raw: '' };
    else if (path.endsWith('/receipt/read')) data = null;
    else if (!['/receipt/store', '/subscription/receipt', '/permission/cas'].some(suffix => path.endsWith(suffix))) throw new Error(`Unexpected request: ${path}`);
    return { data: { data } };
  } }));
  app.actions.on('message.send.target', async () => {
    assert.equal(released, false, '普通消息处理完成前就应尝试飞信推送');
    sendCount++;
    sending.resolve();
    await platformReceipt.promise;
    hasReceipt = true;
    return [createResult(ResultCode.Ok, '送达', { id: 'flymail-receipt' })];
  });
  t.after(() => {
    platformReceipt.resolve();
    standardRelease.resolve();
  });
  const handler = onResponse('message.create', async () => {
    startNotificationStream();
    await standardEntered.promise;
    pending = true;
    stream.enqueue(encoder.encode('event: notification.ready\ndata: {"scope":"flymail"}\n\n'));
    await flymailClaimed.promise;
    await turn();
    t.mock.timers.tick(1_999);
    await turn();
    assert.equal(sendCount, 0, '固定窗口结束前不得发送');
    assert.equal(receipts.length, 0);
    t.mock.timers.tick(1);
    await sending.promise;
    assert.equal(receipts.length, 0, '平台回执待定时不得 ack');
    platformReceipt.resolve();
    await ack.promise;
    stopNotificationStream();
    released = true;
    standardRelease.resolve();
  });
  const result = await app.runHandler(handler, app.events.groupMessage({ platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(sendCount, 1);
  assert.equal(result.messages.length, 1);
  const view = inspectMessage(result.messages[0].nodes);
  assert.match(view.text, /实时飞信内容/);
  assert.match(view.text, /返回通知列表/);
  assert.equal(view.commands.filter(command => command === '/我的通知').length, 1);
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  assert.deepEqual(receipts, [{ route: 'private', reason: 'sent' }]);
});
