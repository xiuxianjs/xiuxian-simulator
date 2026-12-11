import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ChatContactOutbox } from '../src/notification/chatContactOutbox.ts';

test('contact outbox retains the latest observation across reopen and acknowledges it', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'contact-outbox-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const first = { botId: '1', openId: 'local-contact', bid: 'local-player', kind: 'private', occurredAt: 1, groupSeen: false };
  const latest = { ...first, occurredAt: 2 };
  const spool = new ChatContactOutbox(directory);
  await spool.put(first);
  await spool.put(latest);
  await spool.put(first);
  const restored = new ChatContactOutbox(directory);
  const { entries: batch } = await restored.batch();
  assert.deepEqual(batch.map(({ item }) => item), [latest]);
  assert.ok(batch[0].paths.length > 0);
  await restored.acknowledge(batch);
  assert.deepEqual(await restored.batch(), { entries: [], fileCount: 0 });
});
