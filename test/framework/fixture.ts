import { once } from 'node:events';
import { createServer } from 'node:http';
import type { TestContext } from 'node:test';
import { createTestApp } from '../helpers/media-app';

export type BusinessRequest = { path: string; bid: string; body: Record<string, unknown>; idempotencyKey: string; storylinePage?: string; treasureView?: string; masterView?: string; pasture?: string; storagePage?: string; errandsBubble?: string; dailyBubble?: string; towerBatchBubble?: string; bossBubble?: string; meditationBubble?: string; petBubble?: string; listPage?: string; petLoadoutPage?: string; planeView?: string; halfMonthView?: string };

/** Real project HTTP/parsers/hooks; only the backend response and platform are simulated. */
export async function gameFixture(t: TestContext, respond: (request: BusinessRequest) => unknown, statusCode: number | ((request: BusinessRequest) => number) = 200, appConfig: Record<string, unknown> = {}, timeoutMs?: number) {
  const requests: BusinessRequest[] = [];
  const server = createServer(async (req, res) => {
    try {
      req.setEncoding('utf8');
      let body = '';
      for await (const chunk of req) body += chunk;
      const request = {
        path: req.url ?? '',
        ...(req.headers['x-qq-guild-storyline'] ? { storylinePage: String(req.headers['x-qq-guild-storyline']) } : {}),
        ...(req.headers['x-qq-treasure-view'] ? { treasureView: String(req.headers['x-qq-treasure-view']) } : {}),
        ...(req.headers['x-qq-master-info'] ? { masterView: String(req.headers['x-qq-master-info']) } : {}),
        ...(req.headers['x-qq-pet-pasture'] ? { pasture: String(req.headers['x-qq-pet-pasture']) } : {}),
        ...(req.headers['x-qq-storage-page'] ? { storagePage: String(req.headers['x-qq-storage-page']) } : {}),
        ...(req.headers['x-qq-pet-bubble'] ? { petBubble: String(req.headers['x-qq-pet-bubble']) } : {}),
        ...(req.headers['x-qq-errands'] ? { errandsBubble: String(req.headers['x-qq-errands']) } : {}),
        ...(req.headers['x-qq-world-boss'] ? { bossBubble: String(req.headers['x-qq-world-boss']) } : {}),
        ...(req.headers['x-qq-tower-batch'] ? { towerBatchBubble: String(req.headers['x-qq-tower-batch']) } : {}),
        ...(req.headers['x-qq-daily-routine'] ? { dailyBubble: String(req.headers['x-qq-daily-routine']) } : {}),
        ...(req.headers['x-qq-meditation-bubble'] ? { meditationBubble: String(req.headers['x-qq-meditation-bubble']) } : {}),
        ...(req.headers['x-qq-list-page'] ? { listPage: String(req.headers['x-qq-list-page']) } : {}),
        ...(req.headers['x-qq-half-month'] ? { halfMonthView: String(req.headers['x-qq-half-month']) } : {}),
        ...(req.headers['x-qq-plane'] ? { planeView: String(req.headers['x-qq-plane']) } : {}),
        ...(req.headers['x-qq-pet-loadout-page'] ? { petLoadoutPage: String(req.headers['x-qq-pet-loadout-page']) } : {}),
        bid: String(req.headers['x-bid'] ?? ''),
        idempotencyKey: String(req.headers['idempotency-key'] ?? ''),
        body: JSON.parse(body || '{}')
      };
      requests.push(request);
      res.setHeader('Content-Type', 'application/json');
      const responseStatus = typeof statusCode === 'function' ? statusCode(request) : statusCode;
      res.statusCode = responseStatus;
      res.end(JSON.stringify(responseStatus >= 400 ? { error: respond(request) } : { data: respond(request) }));
    } catch {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: { code: 'TEST_FIXTURE_ERROR', message: 'Test fixture rejected request' } }));
    }
  });
  // Bind only to loopback; instance configuration never reads a production YAML.
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No fixture address');
  const app = createTestApp({
    timeoutMs,
    config: {
      processor: { repeated_user_time: 0 },
      'qq-bot': { app_id: '100017' },
      'xiuxian-game': { ...appConfig, backend: { api_url: `http://127.0.0.1:${address.port}`, robot_auth_token: 'offline-fixture-token' } }
    }
  });
  t.after(async () => {
    try {
      await app.dispose();
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server.close(error => (error ? reject(error) : resolve())));
    }
  });
  return { app, requests };
}

export function businessEnvelope(bid: string, data: unknown, replies: Array<Record<string, unknown>> = []) {
  return {
    success: data !== undefined,
    branch: 'business',
    middleware: {
      outcome: 'allow',
      reason: 'ALLOWED',
      identity: { bid, account: { status: 'registered', playerId: 1 } },
      replies,
      contextWarnings: [],
      entry: { routeAllowed: true, maintenance: { disabled: false }, resourcesSettled: false, nativeComebackProcessed: false }
    },
    ...(data === undefined ? {} : { data })
  };
}

export const globalNavigationCommands = ['/我', '/属性面板', '/查看主线', '/我的活动', '/商店'];
