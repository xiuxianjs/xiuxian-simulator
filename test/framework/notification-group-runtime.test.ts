import assert from 'node:assert/strict';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import axios from 'axios';
import { createTestApp } from 'alemonjs/testing';

test('ordinary group messages do not sync contacts or notification activity', async t => {
  const previousDirectory = process.cwd();
  const directory = await mkdtemp(join(tmpdir(), 'notification-group-runtime-'));
  process.chdir(directory);
  t.after(async () => {
    process.chdir(previousDirectory);
    await rm(directory, { recursive: true, force: true });
  });
  const app = createTestApp({
    config: { 'qq-bot': { app_id: '100017' }, 'xiuxian-game': { backend: { api_url: 'https://synthetic.test', worker_token: 'fixture' } } }
  });
  t.after(() => app.dispose());
  const artifact = process.env.XIUXIAN_GROUP_EVENT_RUNTIME_ARTIFACT;
  const { default: plugin } = artifact ? ((await import(pathToFileURL(artifact).href)) as typeof import('../../src/index')) : await import('../../src/index');
  const lifecycle = typeof plugin.callback === 'function' ? await plugin.callback() : plugin.callback;
  const paths: string[] = [];
  t.mock.method(axios, 'create', () => ({
    post: async (path: string) => {
      paths.push(path);

      return { data: { data: { ok: true } } };
    }
  }));
  const event = {
    ...app.events.groupMessage({ platform: 'qq-bot', botId: '100017', userId: 'player' }),
    Target: { platform: 'qq-bot', BotId: '100017', scope: 'group', targetId: 'group' } as const
  };
  const result = await app.runHandler(async () => {
    try {
      await lifecycle.onCreated?.();
      await lifecycle.onEventStart?.({ event, name: event.name });
      await lifecycle.onEventFinished?.({
        event,
        name: event.name,
        reason: 'completed',
        duration: 1,
        hasSendAttempted: false,
        hasSendSucceeded: false,
        lastSendError: null
      });
      await new Promise(resolve => setTimeout(resolve, 350));
      assert.equal(
        paths.some(path => path.endsWith('/contacts/observe')),
        false
      );
      assert.equal(
        paths.some(path => path.endsWith('/activity/remember')),
        false
      );
      await assert.rejects(readdir(join(directory, 'data/robot-chat-outbox')), { code: 'ENOENT' });
    } finally {
      await lifecycle.onDispose?.();
    }
  }, event);
  assert.deepEqual(result.errors, []);
});
