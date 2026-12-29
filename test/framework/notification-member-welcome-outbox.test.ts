import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import axios, { AxiosError } from 'axios';
import { mockBackendConfig } from '../backend-config-helper';

test('旧版欢迎事件重试只恢复成员状态，不再排队欢迎', async t => {
  const { PlatformObservationOutbox } = await import('../../src/notification/platformObservationOutbox');
  mockBackendConfig(t, { api_url: 'https://synthetic.test', worker_token: 'fixture' });
  const directory = await mkdtemp(join(tmpdir(), 'member-welcome-outbox-'));
  const file = join(directory, 'observations.sqlite');
  const outbox = new PlatformObservationOutbox(file, () => 'fixture-route', () => 1000);
  t.after(async () => {
    await outbox.stop();
    await rm(directory, { recursive: true, force: true });
  });
  const target = { platform: 'qq-bot', BotId: '100017', scope: 'group', targetId: 'group' } as const;
  let offline = true;
  const paths: string[] = [];
  t.mock.method(axios, 'create', () => ({
    async post(path: string, body: Record<string, unknown>) {
      if (offline) throw new AxiosError('暂时不可用', 'ECONNRESET');
      paths.push(path);
      assert.equal(body.memberId, 'member');
      assert.equal(body.available, true);
      assert.equal(body.occurredAt, 900);
      return { data: { data: { ok: true } } };
    }
  }));
  await assert.rejects(outbox.recordAvailability(target, true, 900, 'member', false));
  const db = new DatabaseSync(file);
  try {
    const legacy = { welcome: { target, memberId: 'member', observedAt: 900, observedOnly: false } };
    assert.equal(db.prepare('UPDATE observations SET body = ?, retry_at = 0').run(JSON.stringify(legacy)).changes, 1);
    offline = false;
    await outbox.flush();
    assert.equal(db.prepare('SELECT COUNT(*) AS pending FROM observations').get()?.pending, 0);
    assert.equal(paths.length, 1);
    assert.match(paths[0], /availability\/event$/);
  } finally {
    db.close();
  }
});
