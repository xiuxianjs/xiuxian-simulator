import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import planeActivity from '../../src/response/planeActivity/res';
import { gameFixture } from './fixture';

after(() => shutdownLogger());

test('时空活动超过七天后按实际签到天数显示', async t => {
  const { app } = await gameFixture(t, request => {
    if (request.path === '/api/v1/robot/identity') {
      return { bid: request.bid, account: { status: 'registered', playerId: 1 } };
    }
    if (request.path === '/api/v1/players/1/plane-activity/sign') {
      return { attendance: 8, leaves: 1, balance: 10, items: [{ name: '气血丹', amount: 2 }] };
    }
    assert.equal(request.path, '/api/v1/players/1/plane-activity');
    return {
      period: 'plane-test', title: '我的灵宠队友', phase: 'active', startsAt: '2026-12-10T16:00:00Z', endsAt: '2026-12-24T16:00:00Z',
      date: '2026-12-18', signed: true, attendance: 8, leaves: 10, daily: [{ name: '气血丹', quantity: 2 }], products: [], tasks: []
    };
  });

  for (const text of ['/时空活动', '/时空活动 签到 2026-12-18', '/位面活动']) {
    const result = await app.runHandler(planeActivity, app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = inspectMessage(result.messages[0].nodes).text;
    assert.match(message, /签到 8\/14 天/);
    assert.match(message, /时空活动/);
    assert.doesNotMatch(message, /8\/7|位面活动|位面任务/);
  }
});
