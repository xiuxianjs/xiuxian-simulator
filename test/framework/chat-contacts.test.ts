import assert from 'node:assert/strict';
import { after, test, type TestContext } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import axios from 'axios';
import { createTestApp } from 'alemonjs/testing';
import { createGameRouter, takePlayedEvent } from '../../src/router';
import { ChatContactObserver } from '../../src/notification/chatContacts';
import type { ChatContactObservation } from '../../src/api/bot/chat';

after(() => shutdownLogger());
function fixture(t: TestContext) {
  const app = createTestApp({ config: { 'xiuxian-game': { backend: { api_url: 'http://offline.invalid', worker_token: 'test' } } } });
  const observer = new ChatContactObserver(undefined, () => app.clock.now());
  const batches: ChatContactObservation[][] = [];
  t.mock.method(axios, 'create', () => ({
    async post(path: string, body: { items: ChatContactObservation[] }, options: { headers: Record<string, string> }) {
      assert.equal(options.headers['X-Chat-View'], 'observer-v1');
      assert.equal(path, '/api/v1/internal/chat/contacts/observe');
      for (const item of body.items) {
        assert.equal('groupSeen' in item, false);
        assert.notEqual(item.timeUnknown, false);
        if (!item.aliasId) {
          assert.notEqual(item.memberId, item.openId);
        }
      }
      batches.push(body.items);
      return {
        data: {
          items: body.items.map(item => ({
            botId: item.botId,
            openId: item.openId,
            relationState: item.kind === 'private' ? 2 : item.kind === 'removed' ? 0 : 1,
            relationAt: item.occurredAt,
            groupSeen: item.kind === 'group',
            enabled: false
          }))
        }
      };
    }
  }));
  const group = (userId = 'person', at = 1000) =>
    app.events.groupMessage({ platform: 'qq-bot', botId: 'bot', userId }, { Target: { scope: 'group', targetId: 'group' }, OccurredAt: at, uid: 7 });
  const privateMessage = (at = 2000) =>
    app.events.privateMessage({ platform: 'qq-bot', botId: 'bot', userId: 'person' }, { Target: { scope: 'c2c', targetId: 'person' }, OccurredAt: at, uid: 7 });
  t.after(async () => {
    await observer.dispose();
    app.dispose();
  });
  return { app, observer, batches, group, privateMessage };
}

test('普通聊天和成员入群不采集，游戏互动合并，机器人权限独立同步', async t => {
  const { app, observer, batches, group, privateMessage } = fixture(t);
  observer.observe(group());
  observer.observe(privateMessage());
  observer.observe(Object.assign(group('guest'), { uid: 0 }), true);
  observer.observe(app.events.event('member.add', { Platform: 'qq-bot', BotId: 'bot', MemberId: 'guest', Target: { scope: 'group', targetId: 'group' } }));
  await observer.flush();
  assert.equal(batches.length, 0);
  observer.observe(group(), true);
  observer.observe(group('person', 1100), true);
  observer.observe(privateMessage(), true);
  observer.observe(
    app.events.event('guild.join', { Platform: 'qq-bot', BotId: 'bot', UserId: 'operator', Target: { scope: 'group', targetId: 'g' }, OccurredAt: 1000 })
  );
  await app.run(() => observer.flush());
  assert.equal(batches.length, 1);
  assert.deepEqual(
    batches[0].map(item => [item.kind, item.openId]),
    [
      ['group', 'person'],
      ['private', 'person'],
      ['group_join', '']
    ]
  );
  assert.equal(batches[0][0].occurredAt, 1100);
});

test('失败不重放，后续互动可重新同步，销毁取消延迟任务', async t => {
  const { app, group } = fixture(t);
  let calls = 0;
  const observer = new ChatContactObserver(async () => {
    calls++;
    throw new Error('offline');
  });
  observer.observe(group(), true);
  await app.run(() => observer.flush());
  await observer.flush();
  assert.equal(calls, 1);
  observer.observe(group(), true);
  await app.run(() => observer.flush());
  assert.equal(calls, 2);
  observer.observe(group(), true);
  await observer.dispose();
  await observer.flush();
  assert.equal(calls, 2);
});
test('群成员离开采用成员身份；明确的私聊 ID 对才提交别名关联', async t => {
  const { app, batches, observer, group } = fixture(t);
  const event = group('member');
  event.DirectUserId = 'direct';
  observer.observe(event, true);
  await app.run(() => observer.flush());
  assert.equal(batches[0][0].openId, 'direct');
  assert.equal(batches[0][0].aliasId, 'member');
  assert.equal(batches[0][0].memberId, 'member');
  observer.observe(
    app.events.event('member.remove', {
      Platform: 'qq-bot',
      BotId: 'bot',
      UserId: 'operator',
      MemberId: 'member',
      Target: { scope: 'group', targetId: 'group' },
      OccurredAt: 2000
    })
  );
  await app.run(() => observer.flush());
  assert.equal(batches[1][0].openId, 'member');
  assert.equal(batches[1][0].kind, 'group_leave');
});
test('私聊主动接收开关事件同步断连和恢复证据', async t => {
  const { app, observer, batches } = fixture(t);
  for (const [enabled, at] of [
    [false, 1000],
    [true, 2000]
  ] as const) {
    observer.observe(
      app.events.event('private.notice.create', {
        Platform: 'qq-bot',
        BotId: 'bot',
        Target: { scope: 'c2c', targetId: 'person' },
        OccurredAt: at,
        Notice: { type: 'message-permission', enabled }
      })
    );
    await app.run(() => observer.flush());
  }
  assert.equal(batches[0][0].kind, 'removed');
  assert.equal(batches[1][0].kind, 'private');
});

test('慢请求期间合并同一玩家的移除和恢复，单批最多 100 条', async t => {
  const { app, group, privateMessage } = fixture(t);
  const gate = Promise.withResolvers<void>();
  const sent: ChatContactObservation[][] = [];
  const collector = new ChatContactObserver(async items => {
    sent.push(items);
    await gate.promise;
    return {
      items: items.map(item => ({
        botId: item.botId,
        openId: item.openId,
        relationState: 0 as const,
        relationAt: item.occurredAt,
        groupSeen: false,
        enabled: false
      }))
    };
  });
  t.after(async () => {
    gate.resolve();
    await collector.dispose();
  });
  collector.observe(group(), true);
  const first = collector.flush();
  collector.observe(privateMessage(3000), true);
  collector.observe(
    app.events.event('private.friend.remove', {
      Platform: 'qq-bot',
      BotId: 'bot',
      UserId: 'person',
      Target: { scope: 'c2c', targetId: 'person' },
      OccurredAt: 3000
    })
  );
  for (let i = 0; i < 120; i++) collector.observe(group('player' + i), true);
  assert.equal(sent.length, 1);
  gate.resolve();
  await first;
  await collector.flush();
  assert.equal(sent.length, 2);
  assert.equal(sent[1].length, 100);
  assert.equal(sent[1][0].kind, 'removed');
});

test('真实修仙指令守卫通过后，只有带玩家身份的事件进入同步批次', async t => {
  const { app, observer, batches } = fixture(t);
  const router = app.run(createGameRouter).router;
  const entry = router.current.find(r => r.selects?.includes('message.create'));
  assert.ok(entry);
  const loaded = await entry.handler();
  assert.ok('current' in loaded && Array.isArray(loaded.current));
  for (const uid of [0, 7]) {
    const event = app.events.groupMessage(
      { platform: 'qq-bot', botId: 'bot', userId: 'person', text: '/签到' },
      { Target: { scope: 'group', targetId: 'group' }, uid }
    );
    const result = await app.runHandler(loaded.current[0], event);
    assert.deepEqual(result.errors, []);
    const played = takePlayedEvent(event);
    assert.equal(played, true);
    assert.equal(takePlayedEvent(event), false);
    observer.observe(event, played);
    await app.run(() => observer.flush());
    assert.equal(batches.length, uid === 0 ? 0 : 1);
  }
});
