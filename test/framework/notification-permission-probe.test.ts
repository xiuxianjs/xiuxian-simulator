import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import axios from 'axios';
import { dispatchCommunityNotifications } from '../../src/notification/communityDelivery';
import { createResult, getConfig, ResultCode, shutdownLogger } from 'alemonjs';
import { createTestApp } from 'alemonjs/testing';
import * as notificationChannelSource from '../../src/notification/channel';
import type { PermissionState } from '../../src/types/notification';

const artifact = process.env.XIUXIAN_NOTIFICATION_CHANNEL_ARTIFACT;
const { notificationChannel, readNotificationBotRole, readNotificationDestinationPermission, refreshNotificationPermission } = artifact
  ? await import(pathToFileURL(artifact).href) as typeof notificationChannelSource
  : notificationChannelSource;

after(async () => {
  getConfig().dispose();
  await shutdownLogger();
});

test('并发角色检查等待同一次真实框架查询，后续命中快照', async t => {
  const app = createTestApp({ config: { 'qq-bot': { app_id: '123' }, 'xiuxian-game': { backend: { api_url: 'http://offline.invalid', worker_token: 'test-token' } } } });
  t.after(() => app.dispose());
  const target = { platform: 'qq-bot', BotId: 'role-probe', scope: 'group' as const, targetId: 'concurrent' };
  let probes = 0;
  let queries = 0;
  let permissionReads = 0;
  t.mock.method(axios, 'create', () => ({ async post(path: string) {
    if (path.endsWith('/permission/read')) {
      permissionReads++;
      return { data: { data: { state: null, raw: '' } } };
    }
    const data = path.endsWith('/permission/probe') ? { previous: '', acquired: ++probes === 1 } : null;
    return { data: { data } };
  } }));
  app.actions.on('guild.bot.info', async () => {
    queries++;
    await new Promise<void>(resolve => setImmediate(resolve));
    return [createResult(ResultCode.Ok, 'ok', { role: 'admin', allowsProactiveMessages: true })];
  });
  const run = await app.invoke(app.events.groupMessage({ platform: 'qq-bot' }), () => Promise.all([readNotificationBotRole(target), readNotificationBotRole(target)]));
  assert.deepEqual(run.value, ['admin', 'admin']);
  assert.equal(run.actions.filter(action => action.name === 'guild.bot.info').length, 1);
  assert.equal(probes, 1);
  assert.equal(queries, 1);
  assert.equal(permissionReads, 1, 'only the post-probe permission confirmation needs a read');
  assert.equal(await readNotificationBotRole(target), 'admin');
  assert.equal(queries, 1);
});

test('冷却拒绝时不调用平台，已知权限缓存不申请查询额度', async t => {
  const app = createTestApp({ config: { 'qq-bot': { app_id: '123' }, 'xiuxian-game': { backend: { api_url: 'http://offline.invalid', worker_token: 'test-token' } } } });
  t.after(() => app.dispose());
  const target = { platform: 'qq-bot', BotId: 'cooldown-probe', scope: 'group' as const, targetId: 'cooldown' };
  let probes = 0;
  let queries = 0;
  let state: unknown = null;
  t.mock.method(axios, 'create', () => ({ async post(path: string) {
    const data = path.endsWith('/permission/read') ? { state, raw: '' }
      : path.endsWith('/permission/probe') ? (probes++, { previous: '', acquired: false }) : null;
    return { data: { data } };
  } }));
  app.actions.on('guild.bot.info', () => { queries++; return [createResult(ResultCode.Fail, 'unexpected')]; });
  const event = app.events.groupMessage({ platform: 'qq-bot' });
  await assert.rejects(app.invoke(event, () => readNotificationBotRole(target)), /查询冷却/);
  assert.equal(probes, 1);
  assert.equal(queries, 0);
  state = { state: 'allowed', source: 'query', updatedAt: Date.now() };
  assert.deepEqual((await app.invoke(event, () => refreshNotificationPermission(target))).value, state);
  assert.equal(probes, 1);
  assert.equal(queries, 0);
});

test('发送前合并核对目标和权限，兼容旧服务端且离群状态优先', async t => {
  const app = createTestApp({ config: { 'qq-bot': { app_id: '123' }, 'xiuxian-game': { backend: { api_url: 'http://offline.invalid', worker_token: 'test-token' } } } });
  t.after(() => app.dispose());
  const target = { platform: 'qq-bot', BotId: '123', scope: 'group' as const, targetId: 'destination-snapshot' };
  const state = { state: 'allowed', source: 'event', updatedAt: 100 };
  const paths: string[] = [];
  let olderServer = false;
  let departed = false;
  t.mock.method(axios, 'create', () => ({ async post(path: string, body: { includePermission?: boolean }) {
    if (path.endsWith('/availability/read')) {
      assert.equal(body.includePermission, true);
      paths.push('availability');
      const availability = { available: !departed, updatedAt: 200 };
      const data = olderServer ? availability : { availability, permission: departed ? null : state, raw: departed ? '' : JSON.stringify(state) };
      return { data: { data } };
    }
    assert.ok(path.endsWith('/permission/read'));
    paths.push('permission');
    return { data: { data: { state, raw: JSON.stringify(state) } } };
  } }));
  const run = () => app.invoke(app.events.groupMessage({ platform: 'qq-bot' }), () => notificationChannel.read(target));
  assert.deepEqual((await run()).value, state);
  assert.deepEqual(paths.splice(0), ['availability']);
  olderServer = true;
  assert.deepEqual((await run()).value, state);
  assert.deepEqual(paths.splice(0), ['availability', 'permission']);
  for (const legacy of [false, true]) {
    olderServer = legacy;
    departed = true;
    assert.deepEqual((await run()).value, { state: 'blocked', source: 'event', updatedAt: 200 });
    assert.deepEqual(paths.splice(0), ['availability']);
  }
});

test('探测被拒绝时使用回执中的当前状态，只有旧回执才补查', async t => {
  const app = createTestApp({ config: { 'qq-bot': { app_id: '123' }, 'xiuxian-game': { backend: { api_url: 'http://offline.invalid', worker_token: 'test-token' } } } });
  t.after(() => app.dispose());
  const target = { platform: 'qq-bot', BotId: '123', scope: 'group' as const, targetId: 'probe-snapshot' };
  const allowed: PermissionState = { state: 'allowed', source: 'event', updatedAt: 100 };
  let cached: PermissionState | null = null;
  let legacy = false;
  const paths: string[] = [];
  t.mock.method(axios, 'create', () => ({ async post(path: string) {
    const route = path.split('/cache').at(-1);
    paths.push(route!);
    if (route === '/availability/read') {
      return { data: { data: { availability: null, permission: null, raw: '' } } };
    }
    if (route === '/permission/probe') {
      return { data: { data: { acquired: false, previous: cached ? JSON.stringify(cached) : '', ...(legacy ? {} : { state: cached }) } } };
    }
    assert.equal(route, '/permission/read');
    assert.ok(legacy);
    return { data: { data: { state: cached, raw: JSON.stringify(cached) } } };
  } }));
  const run = () => app.invoke(app.events.groupMessage({ platform: 'qq-bot' }),
    () => readNotificationDestinationPermission(target, { deferOnCooldown: true }));
  await assert.rejects(run(), /查询冷却/);
  assert.deepEqual(paths.splice(0), ['/availability/read', '/permission/probe']);
  cached = allowed;
  assert.deepEqual((await run()).value, allowed);
  assert.deepEqual(paths.splice(0), ['/availability/read', '/permission/probe']);
  legacy = true;
  assert.deepEqual((await run()).value, allowed);
  assert.deepEqual(paths.splice(0), ['/availability/read', '/permission/probe', '/permission/read']);
});

test('查询成功后优先使用 CAS 回执，兼容旧服务端的权限回读', async t => {
  const app = createTestApp({ config: { 'qq-bot': { app_id: '123' }, 'xiuxian-game': { backend: { api_url: 'http://offline.invalid', worker_token: 'test-token' } } } });
  t.after(() => app.dispose());
  const blocked: PermissionState = { state: 'blocked', source: 'event', updatedAt: 200 };
  const paths: string[] = [];
  t.mock.method(axios, 'create', () => ({ async post(path: string, body: { target: { targetId: string }; includeCurrent?: boolean; state?: PermissionState }) {
    const route = path.split('/cache').at(-1);
    const id = body.target.targetId;

    paths.push(route!);
    if (route === '/permission/probe') return { data: { data: { acquired: true, previous: '' } } };
    if (route === '/permission/cas') {
      assert.equal(body.includeCurrent, true);
      assert.equal(body.state?.state, 'allowed');
      if (id === 'legacy') return { data: { data: { applied: true } } };
      const state = id === 'blocked' ? blocked : null;

      return { data: { data: { applied: false, state, raw: state ? JSON.stringify(state) : '' } } };
    }
    assert.equal(route, '/permission/read');
    assert.equal(id, 'legacy');
    return { data: { data: { state: blocked, raw: JSON.stringify(blocked) } } };
  } }));
  app.actions.on('guild.bot.info', () => [createResult(ResultCode.Ok, 'ok', { allowsProactiveMessages: true })]);
  const target = { platform: 'qq-bot', BotId: 'cas-snapshot-bot', scope: 'group' as const };
  const run = (targetId: string) => app.invoke(app.events.groupMessage({ platform: 'qq-bot' }),
    () => refreshNotificationPermission({ ...target, targetId }, false, true, null));
  assert.deepEqual((await run('blocked')).value, blocked);
  assert.deepEqual(paths.splice(0), ['/permission/probe', '/permission/cas']);
  assert.equal((await run('missing')).value, null);
  assert.deepEqual(paths.splice(0), ['/permission/probe', '/permission/cas']);
  assert.deepEqual((await run('legacy')).value, blocked);
  assert.deepEqual(paths.splice(0), ['/permission/probe', '/permission/cas', '/permission/read']);
});

test('机器人冷却跨群复用，照常读取实时权限且不因请求耗时延长', async t => {
  const config = (url: string) => ({ 'qq-bot': { app_id: '123' }, 'xiuxian-game': { backend: { api_url: url, worker_token: 'test-token' } } });
  const app = createTestApp({ config: config('http://offline.invalid') });
  t.after(() => app.dispose());
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const probed: string[] = [];
  let availabilityReads = 0;
  let permission: PermissionState | null = null;
  t.mock.method(axios, 'create', () => ({ async post(path: string, body: { target: { targetId: string } }) {
    if (path.endsWith('/availability/read')) {
      availabilityReads++;
      return { data: { data: { availability: null, permission, raw: permission ? JSON.stringify(permission) : '' } } };
    }
    assert.ok(path.endsWith('/permission/probe'));
    probed.push(body.target.targetId);
    now += 150;
    return { data: { data: { acquired: false, previous: '', state: null, botRetryAfterMs: 10_000 } } };
  } }));
  const target = { platform: 'qq-bot', BotId: 'cooldown-ttl-bot', scope: 'group' as const, targetId: 'first' };
  const second = { ...target, targetId: 'second' };
  const run = (current: typeof target, deferOnCooldown = false) => app.invoke(app.events.groupMessage({ platform: 'qq-bot' }),
    () => readNotificationDestinationPermission(current, { deferOnCooldown }));
  assert.equal((await run(target)).value, null);
  await assert.rejects(run(second, true), /查询冷却/);
  permission = { state: 'allowed', source: 'event', updatedAt: 100 };
  assert.deepEqual((await run(second, true)).value, permission);
  assert.deepEqual(probed, ['first']);
  assert.equal(availabilityReads, 3);
  permission = null;
  assert.equal((await run({ ...target, BotId: 'different-bot', targetId: 'other-bot' })).value, null);
  now = 11_000; // First request start plus the Redis TTL, before response time plus TTL.
  assert.equal((await run(second)).value, null);
  app.configure(config('http://other.invalid'));
  assert.equal((await run({ ...target, targetId: 'other-backend' })).value, null);
  await assert.rejects(app.invoke(app.events.groupMessage({ platform: 'qq-bot' }),
    () => refreshNotificationPermission({ ...target, targetId: 'forced' }, true, true)), /查询冷却/);
  assert.deepEqual(probed, ['first', 'other-bot', 'second', 'other-backend', 'forced']);
});

test('冷却到期时同机器人并发群只向服务端申请一次探测', { timeout: 5000 }, async t => {
  const app = createTestApp({ config: { 'qq-bot': { app_id: '123' }, 'xiuxian-game': { backend: { api_url: 'http://offline.invalid', worker_token: 'test-token' } } } });
  t.after(() => app.dispose());
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const probed: string[] = [];
  const firstReceipt = Promise.withResolvers<void>();
  const platformQuery = Promise.withResolvers<void>();
  t.mock.method(axios, 'create', () => ({ async post(path: string, body: { target: { targetId: string } }) {
    if (path.endsWith('/permission/read')) {
      return { data: { data: { state: null, raw: '' } } };
    }
    if (path.endsWith('/permission/probe')) {
      const group = body.target.targetId;

      probed.push(group);
      if (group === 'winner') {
        await firstReceipt.promise;
      }
      return { data: { data: { acquired: group === 'winner', previous: '', state: null, botRetryAfterMs: 60_000 } } };
    }
    assert.ok(path.endsWith('/permission/cas'));
    return { data: { data: null } };
  } }));
  app.actions.on('guild.bot.info', async () => {
    await platformQuery.promise;
    return [createResult(ResultCode.Ok, 'ok', { role: 'admin', allowsProactiveMessages: true })];
  });
  const target = { platform: 'qq-bot', BotId: 'concurrent-cooldown-bot', scope: 'group' as const, targetId: 'initial' };
  const refresh = (targetId: string, deferOnCooldown = false) => refreshNotificationPermission({ ...target, targetId }, false, deferOnCooldown, null);
  await app.invoke(app.events.groupMessage({ platform: 'qq-bot' }), async () => {
    await refresh('initial');
    now += 60_000;
    const winner = refresh('winner');
    const followers = Promise.allSettled([refresh('another'), refresh('deferred', true)]);
    await new Promise<void>(resolve => setImmediate(resolve));
    const probedBeforeReceipt = [...probed];
    firstReceipt.resolve();
    const results = await followers;
    platformQuery.resolve();
    await winner;
    assert.deepEqual(probedBeforeReceipt, ['initial', 'winner']);
    assert.deepEqual(probed, ['initial', 'winner']);
    assert.deepEqual(results[0], { status: 'fulfilled', value: null });
    assert.equal(results[1].status, 'rejected');
    if (results[1].status === 'rejected') assert.match(results[1].reason.message, /查询冷却/);
  });
});

for (const firstFails of [false, true]) {
  test(`并发群可以自行探测，首个请求失败或未返回机器人冷却 firstFails=${firstFails}`, async t => {
    const app = createTestApp({ config: { 'qq-bot': { app_id: '123' }, 'xiuxian-game': { backend: { api_url: 'http://offline.invalid', worker_token: 'test-token' } } } });
    t.after(() => app.dispose());
    const probed: string[] = [];
    t.mock.method(axios, 'create', () => ({ async post(path: string, body: { target: { targetId: string } }) {
      assert.ok(path.endsWith('/permission/probe'));
      const group = body.target.targetId;

      probed.push(group);
      if (group === 'first' && firstFails) throw new Error('probe unavailable');
      return { data: { data: { acquired: false, previous: '', state: null } } };
    } }));
    const target = { platform: 'qq-bot', BotId: `no-cooldown-${firstFails}`, scope: 'group' as const };
    const { value: results } = await app.invoke(app.events.groupMessage({ platform: 'qq-bot' }),
      () => Promise.allSettled(['first', 'second'].map(targetId => refreshNotificationPermission({ ...target, targetId }, false, false, null)))
    );
    assert.deepEqual(probed, ['first', 'second']);
    assert.equal(results[0].status, firstFails ? 'rejected' : 'fulfilled');
    assert.deepEqual(results[1], { status: 'fulfilled', value: null });
  });
}

test('官服多机器人中一个领取失败不阻断另一个', async t => {
  const app = createTestApp({ config: {
    'qq-bot': { bots: { '101': {}, '202': {} }, default_bot: '101' },
    'xiuxian-game': { backend: { api_url: 'http://offline.invalid', worker_token: 'test-token' } }
  } });
  t.after(() => app.dispose());
  const claimed: string[] = [];
  t.mock.method(axios, 'create', () => ({ async post(path: string, body: { botId: string }) {
    assert.ok(path.endsWith('/community/claim'));
    claimed.push(body.botId);
    if (body.botId === '101') throw new Error('first bot unavailable');
    return { data: { data: null } };
  } }));
  await assert.rejects(app.invoke(app.events.groupMessage({ platform: 'qq-bot' }), () => dispatchCommunityNotifications()), /community\/claim/);
  assert.deepEqual(claimed.sort(), ['101', '202']);
});

for (const deferredFirst of [false, true]) {
  test(`共享探测不共享调用者冷却策略 deferredFirst=${deferredFirst}`, async t => {
    const app = createTestApp({ config: { 'qq-bot': { app_id: '123' }, 'xiuxian-game': { backend: { api_url: 'http://offline.invalid', worker_token: 'test-token' } } } });
    t.after(() => app.dispose());
    let probes = 0;
    t.mock.method(axios, 'create', () => ({ async post(path: string) {
      if (path.endsWith('/permission/probe')) {
        probes++;
        await new Promise<void>(resolve => setImmediate(resolve));
        return { data: { data: { previous: '', acquired: false } } };
      }
      assert.ok(path.endsWith('/permission/read'));
      return { data: { data: { state: null, raw: '' } } };
    } }));
    const target = { platform: 'qq-bot', BotId: '123', scope: 'group' as const, targetId: `mixed-${deferredFirst}` };
    const run = await app.invoke(app.events.groupMessage({ platform: 'qq-bot' }), () => Promise.allSettled(
      [deferredFirst, !deferredFirst].map(deferred => refreshNotificationPermission(target, false, deferred))
    ));
    const normal = run.value[deferredFirst ? 1 : 0];
    const deferred = run.value[deferredFirst ? 0 : 1];
    assert.deepEqual(normal, { status: 'fulfilled', value: null });
    assert.equal(deferred.status, 'rejected');
    if (deferred.status === 'rejected') assert.match(deferred.reason.message, /查询冷却/);
    assert.equal(probes, 1);
    assert.equal(run.actions.length, 0);
  });
}
