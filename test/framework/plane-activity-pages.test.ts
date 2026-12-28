import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import planeActivity from '../../src/response/planeActivity/res';
import { gameFixture } from './fixture';

after(() => shutdownLogger());

test('时空活动完整响应与按页响应保留气泡、指令和越界页', async t => {
  const daily = [{ name: '灵草', quantity: 2 }];
  const tasks = Array.from({ length: 5 }, (_, i) => ({ id: String(i), name: `任务${i}`, done: i === 3, condition: '完成一次' }));
  const products = tasks.map(task => ({ id: task.id, currency: 'SPIRIT_CRYSTAL', price: 10, remaining: 3, item: daily[0] }));
  const records = tasks.map(task => ({ recordedAt: '2026-12-18T16:00:00Z', items: [{ name: task.name, amount: 2 }] }));
  const common = { phase: 'active', title: '春华', startsAt: '2026-12-10T16:00:00Z', endsAt: '2026-12-24T16:00:00Z', signed: true, attendance: 8, leaves: 10, daily };
  const full = { ...common, period: 'spring', products, tasks };
  const pages: Record<string, unknown> = {
    'v1/sign': { period: 'spring', startsAt: common.startsAt, endsAt: common.endsAt },
    'v1/home': { ...common, doneCount: 1, taskCount: 5 },
    'v1/tasks/2': { phase: 'active', count: 5, tasks: tasks.slice(3) },
    'v1/shop/2/SPIRIT_CRYSTAL': {
      phase: 'active',
      endsAt: common.endsAt,
      count: 5,
      products: products.slice(3).map(({ id, price, remaining, item }) => ({ id, price, remaining, item }))
    },
    'v1/history/99': { count: 5, records: records.slice(3) }
  };
  let legacy = true;
  const { app, requests } = await gameFixture(t, request => {
    if (request.path === '/api/v1/robot/identity') {
      return { bid: request.bid, account: { status: 'registered', playerId: 1 } };
    }
    if (request.path.endsWith('/sign')) {
      assert.equal(request.body.period, 'spring');
      return { attendance: 8, leaves: 1, balance: 10 };
    }
    if (request.path.includes('/history?')) {
      return records;
    }
    return legacy ? full : pages[request.planeView ?? ''];
  });
  const run = async (text: string) => {
    const result = await app.runHandler(planeActivity, app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    return result.messages[0];
  };
  for (const [text, view] of [
    ['/时空活动', 'v1/home'],
    ['/时空活动 签到 2026-12-18', 'v1/sign'],
    ['/时空活动 任务 2', 'v1/tasks/2'],
    ['/时空活动 商店 灵晶 2', 'v1/shop/2/SPIRIT_CRYSTAL'],
    ['/时空活动 记录 99', 'v1/history/99']
  ]) {
    legacy = true;
    const before = await run(text);
    legacy = false;
    const start = requests.length;
    const after = await run(text);
    assert.deepEqual(requests.slice(start).filter(r => r.path.endsWith('/plane-activity')).map(r => r.planeView), [view]);
    assert.ok(!requests.slice(start).some(request => request.path.includes('/history?')));
    assert.deepEqual(after.nodes, before.nodes);
    assert.deepEqual(after.commands, before.commands);
    assert.match(after.text, text.includes('签到') ? /签到 8\/14 天/ : text === '/时空活动' ? /时空任务 1\/5/ : text.includes('商店') ? /兑换 3 份/ : /任务4/);
  }
});
