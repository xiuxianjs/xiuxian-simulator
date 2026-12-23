import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient } from '../../src/api/core/client';

test('experience overflow confirmation passes SDK path validation and reaches the backend', async () => {
  let requestedUrl: string | undefined;
  const client = createClient({
    baseUrl: 'https://overflow.test',
    identity: { kind: 'robot', token: 'local', bid: 'player' },
    adapter: async config => {
      requestedUrl = config.url;
      return { status: 200, statusText: 'OK', headers: {}, config, data: JSON.stringify({ data: { ok: true } }) };
    }
  });
  const reference = 'r1_2ph_ov_my01xqng_47079e9ae43bf297554c75c9';

  const response = await client.request('post_v2_robot_business_operation', {
    path: { operation: 'experience.overflow-confirm' },
    body: {
      platform: 'qq-bot',
      messageText: `/确认修为溢出 ${reference}`,
      arguments: { reference }
    },
    idempotencyKey: 'overflow-confirm-message'
  });

  assert.deepEqual(response, { ok: true });
  assert.equal(requestedUrl, 'https://overflow.test/api/v2/robot/business/experience.overflow-confirm');
});
