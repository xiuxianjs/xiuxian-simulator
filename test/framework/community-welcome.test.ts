import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test, type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import axios, { AxiosError } from 'axios';
import { createResult, ResultCode, shutdownLogger } from 'alemonjs';
import { createTestApp, inspectMessage } from 'alemonjs/testing';
import * as communityDeliverySource from '../../src/notification/communityDelivery';
import type { CommunityBatch } from '../../src/api/bot/notification-cache';

after(() => shutdownLogger());

const artifact = process.env.XIUXIAN_COMMUNITY_DELIVERY_ARTIFACT;
const { dispatchCommunityNotifications } = artifact
  ? await import(pathToFileURL(artifact).href) as typeof communityDeliverySource
  : communityDeliverySource;

function fixture(t: TestContext) {
  const cwd = process.cwd();
  const directory = mkdtempSync(join(tmpdir(), 'community-receipts-'));
  process.chdir(directory);
  t.after(() => {
    process.chdir(cwd);
    rmSync(directory, { recursive: true, force: true });
  });
  const batches: CommunityBatch[] = [];
  let readDestination: (() => boolean) | undefined;
  let destinationReads = 0;
  let standalonePermissionReads = 0;
  let finishQueueHint = false;
  let afterFinish: (() => void) | undefined;
  const receipts = new Map<string, unknown>();
  const leases = new Set<string>();
  const missingReceipts = new Set<string>();
  const finished: Array<{ eventId: string; retry: boolean; deferred?: true }> = [];
  const finishRequests: boolean[] = [];
  const finishConsumers: string[] = [];
  const unavailable = new Set<string>();
  let shopRaidEnabled = false;
  let rejectSend = false;
  let loseClaimResponse = false;
  let lostClaim: CommunityBatch | null = null;
  const claimRequests: Array<{ path: string; body: Record<string, unknown> }> = [];
  t.mock.method(axios, 'create', () => ({
    async post(path: string, body: Record<string, any>) {
      if (path.endsWith('/community/finish')) {
        finishRequests.push(body.retry);
        finishConsumers.push(body.consumer);
      }
      if (/\/community\/claim(?:\/recover)?$/.test(path)) claimRequests.push({ path, body });
      if (unavailable.has(path.split('/cache').at(-1)!)) {
        throw new AxiosError('通知缓存暂时失联', 'ERR_BAD_RESPONSE', undefined, undefined, {
          status: 503, data: {}, headers: {}, config: {}
        } as never);
      }
      let data: unknown = null;
      if (path.endsWith('/community/claim')) {
        if (loseClaimResponse) {
          loseClaimResponse = false;
          lostClaim = batches.shift() ?? null;
          throw new AxiosError('模拟失去领取响应', 'ECONNRESET');
        }
        data = batches.shift() ?? null;
      }
      else if (path.endsWith('/community/claim/recover')) {
        data = lostClaim;
      }
      else if (path.endsWith('/community/settings/read')) data = { welcomeEnabled: true, requestReminders: true, shopRaidEnabled };
      else if (path.endsWith('/availability/read')) {
        if (readDestination && body.includePermission === true) {
          destinationReads++;
          const available = readDestination();
          return { data: { data: {
            availability: { available, updatedAt: destinationReads },
            permission: available ? { state: 'allowed', source: 'event', updatedAt: 1 } : null,
            raw: ''
          } } };
        }
        data = { available: true, updatedAt: 1 };
      }
      else if (path.endsWith('/permission/probe')) data = { previous: '', acquired: true };
      else if (path.endsWith('/permission/read')) {
        standalonePermissionReads++;
        data = { state: { state: 'allowed', source: 'event', updatedAt: 1 }, raw: '' };
      }
      else if (path.endsWith('/permission/cas')) data = { applied: true, state: body.state, raw: JSON.stringify(body.state) };
      else if (path.endsWith('/permission/failure')) data = null;
      else if (path.endsWith('/receipt/read')) data = receipts.get(body.eventId) ?? null;
      else if (path.endsWith('/receipt/lease/acquire')) {
        data = { acquired: !leases.has(body.eventId) };
        leases.add(body.eventId);
      }
      else if (path.endsWith('/receipt/store')) {
        if (missingReceipts.has(body.eventId)) throw new Error('模拟回执存储失败');
        receipts.set(body.eventId, body.receipt);
      }
      else if (path.endsWith('/community/finish')) {
        finished.push({ eventId: body.eventId, retry: body.retry, ...(body.deferred ? { deferred: true } : {}) });
        if (finishQueueHint) assert.equal(body.queueHint, true);
        data = { ok: true, ...(finishQueueHint ? { keepClaiming: batches.length > 0 } : {}) };
        afterFinish?.();
      }
      else throw new Error(`Unexpected request: ${path}`);
      return { data: { data } };
    }
  }));
  const app = createTestApp({ config: {
    'qq-bot': { app_id: '123' },
    'xiuxian-game': { backend: { api_url: 'http://offline.invalid', worker_token: 'fixture', robot_auth_token: 'robot-fixture' } }
  } });
  t.after(() => app.dispose());
  app.actions.on('guild.bot.info', () => [createResult(ResultCode.Ok, 'ok', { role: 'admin', allowsProactiveMessages: true })]);
  app.actions.on('message.send.target', () => rejectSend
    ? [createResult(ResultCode.Fail, '发送未被平台接受')]
    : [createResult(ResultCode.Ok, '送达', { id: 'request-receipt' })]);
  const batch = (eventId: string, items: string[]): CommunityBatch => ({
    eventId, kind: 'request', items,
    target: { platform: 'qq-bot', BotId: 'community-bot', scope: 'group', targetId: 'request-group' }
  });
  const run = (...values: CommunityBatch[]) => {
    batches.push(...values);
    return app.runHandler(dispatchCommunityNotifications, app.events.groupMessage({ platform: 'qq-bot', botId: 'community-bot' }));
  };
  return { app, batch, run, finished, finishRequests, finishConsumers, receipts, missingReceipts, unavailable, claimRequests,
    enableDestinationReads: (leaveBeforeSend: boolean) => {
      readDestination = () => !leaveBeforeSend || destinationReads === 1;
    },
    getDestinationReads: () => ({ combined: destinationReads, permissionOnly: standalonePermissionReads }),
    enableFinishQueueHint: () => { finishQueueHint = true; },
    wakeAfterNextFinish: (value: CommunityBatch) => {
      afterFinish = () => {
        afterFinish = undefined;
        batches.push(value);
        void dispatchCommunityNotifications();
      };
    },
    enableShopRaid: () => { shopRaidEnabled = true; },
    loseNextClaimResponse: () => { loseClaimResponse = true; },
    rejectDelivery: (reject: boolean) => { rejectSend = reject; } };
}

for (const leaveBeforeSend of [false, true]) {
  test(`群通知预检和发送前复核分别合并读取，离群阻止发送 leaveBeforeSend=${leaveBeforeSend}`, async t => {
    const { run, batch, enableDestinationReads, getDestinationReads, receipts } = fixture(t);
    enableDestinationReads(leaveBeforeSend);
    const value = batch('destination-checked-twice', ['member']);
    const result = await run(value);

    assert.deepEqual(result.errors, []);
    assert.deepEqual(getDestinationReads(), { combined: 2, permissionOnly: 0 });
    assert.equal(result.messages.length, leaveBeforeSend ? 0 : 1);
    assert.equal(receipts.has(value.eventId), !leaveBeforeSend);
  });
}

test('完成回执确认队列为空时省掉最后一次领取，新一轮唤醒仍可投递', async t => {
  const { run, batch, enableFinishQueueHint, claimRequests, finished } = fixture(t);
  enableFinishQueueHint();
  const first = batch('queued-first', ['member-one']);
  const second = batch('queued-second', ['member-two']);
  const result = await run(first, second);

  assert.deepEqual(result.errors, []);
  assert.equal(result.messages.length, 2);
  assert.equal(claimRequests.length, 2);
  assert.deepEqual(finished.map(item => item.eventId), [first.eventId, second.eventId]);

  const third = batch('queued-after-drain', ['member-three']);
  const later = await run(third);
  assert.deepEqual(later.errors, []);
  assert.equal(later.messages.length, 1);
  assert.equal(claimRequests.length, 3);
  assert.equal(finished.at(-1)?.eventId, third.eventId);
});

test('旧服务端完成回执没有队列提示时继续领取到空批次', async t => {
  const { run, batch, claimRequests } = fixture(t);
  const result = await run(batch('old-server-drain', ['member']));

  assert.deepEqual(result.errors, []);
  assert.equal(result.messages.length, 1);
  assert.equal(claimRequests.length, 2);
});

test('空队列回执在途时到达的唤醒仍处理新批次', async t => {
  const { run, batch, claimRequests, finished, enableFinishQueueHint, wakeAfterNextFinish } = fixture(t);
  const first = batch('finish-before-wake', ['first']);
  const second = batch('arrived-during-finish', ['second']);
  enableFinishQueueHint();
  wakeAfterNextFinish(second);

  const result = await run(first);
  assert.deepEqual(result.errors, []);
  assert.equal(result.messages.length, 2);
  assert.equal(claimRequests.length, 2);
  assert.deepEqual(finished.map(item => item.eventId), [first.eventId, second.eventId]);
});

test('领取响应丢失后只读取原租约，再继续投递', async t => {
  const { run, batch, loseNextClaimResponse, claimRequests, finished } = fixture(t);
  const value = batch('request-lost-claim', ['member']);

  loseNextClaimResponse();
  const delivered = await run(value);
  assert.deepEqual(delivered.errors, []);
  assert.equal(delivered.messages.length, 1);
  assert.match(claimRequests[0].path, /\/claim$/);
  assert.match(claimRequests[1].path, /\/claim\/recover$/);
  assert.deepEqual(claimRequests[1].body, claimRequests[0].body);
  assert.deepEqual(finished, [{ eventId: value.eventId, retry: false }]);
});

test('领取和回查连续失败后，下次唤醒继续回查原领取令牌', async t => {
  const { run, batch, loseNextClaimResponse, unavailable, claimRequests, finished, finishConsumers } = fixture(t);
  const value = batch('request-lost-claim-recovery-unavailable', ['member']);
  loseNextClaimResponse();
  unavailable.add('/community/claim/recover');
  await assert.rejects(run(value), /community\/claim/);
  assert.equal(claimRequests.length, 2);
  assert.deepEqual(finished, []);

  unavailable.delete('/community/claim/recover');
  const delivered = await run();
  assert.deepEqual(delivered.errors, []);
  assert.equal(delivered.messages.length, 1);
  assert.match(claimRequests[2].path, /\/claim\/recover$/);
  assert.deepEqual(claimRequests[2].body, claimRequests[0].body);
  assert.deepEqual(finished, [{ eventId: value.eventId, retry: false }]);
  assert.deepEqual(finishConsumers, [claimRequests[0].body.consumer]);
});

test('重开领取模块后，只接管已退出进程的原领取回执', async t => {
  const { app, run, batch, loseNextClaimResponse, unavailable, claimRequests } = fixture(t);
  const value = batch('request-reopened-claim', ['member']);
  loseNextClaimResponse();
  unavailable.add('/community/claim/recover');
  await assert.rejects(run(value), /community\/claim/);
  assert.equal(claimRequests.length, 2);
  unavailable.delete('/community/claim/recover');

  const db = new DatabaseSync('data/notification-delivery/receipts.sqlite');
  t.after(() => db.close());
  const scanned = db.prepare("SELECT id, body FROM delivery_receipts WHERE id LIKE 'community-claim:%'").get();
  assert.equal(typeof scanned?.id, 'string');
  assert.equal(typeof scanned?.body, 'string');
  const entry = JSON.parse(scanned!.body as string);
  assert.deepEqual(entry.request, claimRequests[0].body);
  const setOwner = db.prepare('UPDATE delivery_receipts SET body = ? WHERE id = ?');
  const updateOwner = (ownerPID: number) => setOwner.run(JSON.stringify({ ...entry, ownerPID }), scanned!.id as string);
  updateOwner(process.ppid);

  const cacheModule = artifact
    ? new URL('../api/bot/notification-cache.js', pathToFileURL(artifact))
    : new URL('../../src/api/bot/notification-cache.ts', import.meta.url);
  cacheModule.searchParams.set('fixture', 'reopened');
  const fresh = await import(cacheModule.href) as typeof import('../../src/api/bot/notification-cache');
  const dispatch = () => app.invoke(app.events.groupMessage({ platform: 'qq-bot' }), () => fresh.claimCommunityNotification('123'));
  assert.equal((await dispatch()).value, null);
  assert.equal(claimRequests.length, 2);

  const previous = spawnSync(process.execPath, ['-e', '']);
  assert.equal(previous.status, 0);
  updateOwner(previous.pid);
  const restored = await dispatch();
  assert.deepEqual(restored.value?.batch, value);
  assert.equal(restored.value?.consumer, entry.request.consumer);
  assert.match(claimRequests[2].path, /\/claim\/recover$/);
  assert.deepEqual(claimRequests[2].body, claimRequests[0].body);
  const storedRow = db.prepare('SELECT id FROM delivery_receipts WHERE id = ?');
  assert.ok(storedRow.get(scanned!.id as string), '领取恢复还没有完成原批次');
  assert.ok(restored.value?.clearRecovery);
  restored.value.clearRecovery();
  assert.equal(storedRow.get(scanned!.id as string), undefined);
});

test('领取响应丢失但找不到原租约时保留错误，不再发起领取', async t => {
  const { run, batch, unavailable, claimRequests, finished } = fixture(t);
  unavailable.add('/community/claim');

  await assert.rejects(run(batch('request-claim-not-committed', ['member'])), /status=503/);
  assert.equal(claimRequests.length, 2);
  assert.match(claimRequests[0].path, /\/claim$/);
  assert.match(claimRequests[1].path, /\/claim\/recover$/);
  assert.deepEqual(finished, []);
});

test('缓存读失败时延后申请提醒，恢复后发送同一批次', async t => {
  const { run, batch, unavailable, finished } = fixture(t);
  const value = batch('request-cache-outage', ['member']);

  for (const path of ['/receipt/read', '/community/settings/read', '/permission/read']) {
    unavailable.add(path);
    const result = await run(value);
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 0);
    assert.deepEqual(finished.at(-1), { eventId: value.eventId, retry: true, deferred: true });
    unavailable.delete(path);
  }
  const delivered = await run(value);
  assert.deepEqual(delivered.errors, []);
  assert.equal(delivered.messages.length, 1);
  assert.deepEqual(finished.at(-1), { eventId: value.eventId, retry: false });
});

test('完成回执失败时保留已送达记录，恢复后只补完成回执', async t => {
  const { run, batch, unavailable, finishRequests, receipts, missingReceipts } = fixture(t);
  const value = batch('request-finish-cache-outage', ['member']);

  unavailable.add('/community/finish');
  missingReceipts.add(value.eventId);
  await assert.rejects(run(value), /status=503/);
  assert.deepEqual(finishRequests, [false]);
  assert.equal(receipts.has(value.eventId), false);
  unavailable.delete('/community/finish');
  const recovered = await run(value);
  assert.deepEqual(recovered.errors, []);
  assert.equal(recovered.messages.length, 0);
  assert.deepEqual(finishRequests, [false, false]);
});

test('回查领取成功后，完成确认失败仍保留原令牌供重试', async t => {
  const { run, batch, loseNextClaimResponse, unavailable, claimRequests, finishRequests, finishConsumers, receipts } = fixture(t);
  const value = batch('request-recovered-claim-finish-outage', ['member']);
  loseNextClaimResponse();
  unavailable.add('/community/finish');
  await assert.rejects(run(value), /status=503/);
  assert.deepEqual(finishRequests, [false]);
  assert.deepEqual(receipts.get(value.eventId), { route: 'group', reason: 'sent' });

  unavailable.delete('/community/finish');
  const retried = await run();
  assert.deepEqual(retried.errors, []);
  assert.equal(retried.messages.length, 0);
  assert.match(claimRequests[2].path, /\/claim\/recover$/);
  assert.deepEqual(claimRequests[2].body, claimRequests[0].body);
  assert.deepEqual(finishRequests, [false, false]);
  assert.deepEqual(finishConsumers, [claimRequests[0].body.consumer, claimRequests[0].body.consumer]);
});

test('商运招募公示仅投给启用群，重复认领和过期消息都不发送', async t => {
  const { run, batch, enableShopRaid, receipts } = fixture(t);
  const value: CommunityBatch = {
    ...batch('convoy-12', ['12']),
    kind: 'shop-raid',
    convoy: { id: 12, departureAt: new Date(Date.now() + 60_000).toISOString(), nextGuardSeat: 1,
      manifest: [{ currency: 'SPIRIT_STONE', quantity: 1000 }] }
  };
  assert.equal((await run(value)).messages.length, 0);
  enableShopRaid();
  const delivered = await run(value);
  assert.deepEqual(delivered.errors, []);
  assert.equal(delivered.messages.length, 1);
  const view = inspectMessage(delivered.messages[0].nodes);
  assert.match(view.text, /万宝楼商队.*护卫招募中/);
  assert.match(view.text, /灵石 ×1000/);
  assert.deepEqual(view.commands, ['/加入商运护卫 12 1', '/打劫队 创建', '/商运 12']);
  assert.deepEqual(receipts.get(value.eventId), { route: 'group', reason: 'sent' });
  assert.equal((await run(value)).messages.length, 0);
  const expired = { ...value, eventId: 'expired', convoy: { ...value.convoy, departureAt: new Date(0).toISOString() } };
  assert.equal((await run(expired)).messages.length, 0);
});

test('商运 QQ 已送达但回执暂时写不进时，同车重试不再发卡', async t => {
  const { run, batch, enableShopRaid, missingReceipts, finished, receipts } = fixture(t);
  enableShopRaid();
  const value: CommunityBatch = {
    ...batch('convoy-13', ['13']),
    kind: 'shop-raid',
    convoy: { id: 13, departureAt: new Date(Date.now() + 60_000).toISOString(),
      manifest: [{ currency: 'SPIRIT_STONE', quantity: 1000 }] }
  };
  missingReceipts.add(value.eventId);
  assert.equal((await run(value)).messages.length, 1);
  assert.equal(receipts.has(value.eventId), false);
  assert.equal((await run(value)).messages.length, 0);
  assert.deepEqual(finished, [{ eventId: value.eventId, retry: false }, { eventId: value.eventId, retry: false }]);
});

test('历史欢迎批次直接完成，不发消息、不阻塞加群申请提醒', async t => {
  const { run, batch, finished, receipts } = fixture(t);
  const result = await run({ ...batch('legacy', ['member']), kind: 'welcome' }, batch('next', ['application']));
  assert.deepEqual(result.errors, []);
  assert.equal(result.messages.length, 1);
  assert.match(inspectMessage(result.messages[0].nodes).text, /加群申请/);
  assert.equal(receipts.has('legacy'), false);
  assert.deepEqual(finished, [{ eventId: 'legacy', retry: false }, { eventId: 'next', retry: false }]);
});
