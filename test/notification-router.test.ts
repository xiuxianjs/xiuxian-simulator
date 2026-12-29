import assert from 'node:assert/strict';
import { test } from 'node:test';
import router from '../src/router';
import { handleNotificationLifecycle, type LifecycleEvent } from '../src/notification/lifecycle';
import { handleCommunityJoinRequest } from '../src/notification/community';
import { handleNotificationPermissionEvent } from '../src/notification/channel';
import { sendNotificationWelcome } from '../src/notification/welcome';

test('main router selects platform events precisely without platform restriction', () => {
  const expected = [
    ['notice.create', 'private.notice.create'],
    ['private.friend.add', 'guild.join'],
    ['private.friend.remove', 'guild.exit', 'member.add', 'member.remove'],
  ];
  const commands = new Set(['message.create', 'private.message.create', 'interaction.create', 'private.interaction.create']);
  const platformRoutes = router.current.filter(entry => {
    const events = Array.isArray(entry.selects) ? entry.selects : [entry.selects];

    return events.some(name => typeof name !== 'string' || !commands.has(name));
  });
  assert.deepEqual(platformRoutes.map(entry => entry.selects), expected);
  for (const entry of platformRoutes) {
    assert.equal(entry.platform, undefined);
  }
});

test('QQ-only notification actions safely ignore events from other platforms', async () => {
  const other = { Platform: 'other', name: 'member.add' } as LifecycleEvent;
  await handleNotificationLifecycle(other);
  await handleCommunityJoinRequest({ Platform: 'other', name: 'notice.create' } as Parameters<typeof handleCommunityJoinRequest>[0]);
  await handleNotificationPermissionEvent({ Platform: 'other', name: 'notice.create' } as Parameters<typeof handleNotificationPermissionEvent>[0]);
  let sent = false;
  await sendNotificationWelcome(other, async () => { sent = true; });
  assert.equal(sent, false);
});
