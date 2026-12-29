import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { parseRobotTowerBatch } from '../../src/api/bot/ranking-robot-query';
import { parseTongtianBatch } from '../../src/api/bot/tongtian-tower';
import handler from '../../src/response/ranking/batchChallenge/res';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

const unit = { Name: '道友', HP: 10, MaxHP: 10, Dead: false };
const challenge = {
  success: false, message: '挑战失败', oldRank: 20, newRank: 20, rankImproved: false, experienceGained: 15,
  baseExperience: 15, experienceBonusText: '', reputationGained: 15, battle: { Winner: 'B', Rounds: 1, SideA: [unit], SideB: [unit] }
};
const summary = {
  startRank: 20, finalRank: 20, winCount: 0, lossCount: 2, experienceGained: 30, experienceBonusText: '', reputationGained: 30,
  treasureEffects: [{ treasureId: 606, name: '太初归元珠', description: '宝物「太初归元珠」替你化去了此番消耗。', benefits: ['元力免耗+15'] }]
};
const events = [
  { index: 1, displayText: '第1次：挑战失败', logId: 'tower-one', needPotion: false },
  { index: 2, displayText: '第2次：冷却中，跳过', needPotion: false },
  { index: 2, displayText: '第2次：挑战失败', logId: 'tower-two', needPotion: false },
  { index: 3, displayText: '第3次：元力不足', needPotion: true }
];
const compact = { ...summary, projection: 'towerBatchV1', roundCount: 2, events };
const full = {
  ...summary, rounds: [challenge, challenge], stopReason: 'qi',
  events: events.map(event => ({ ...event, message: event.displayText, outcome: event.logId ? 'completed' : 'stopped',
    ...(event.logId ? { challenge } : {}) }))
};

test('连续爬塔气泡保留跳过、回忆、元力和宝物，工具调用仍要求完整战报', async t => {
  let data: unknown = full;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data));
  const render = async () => {
    const result = await app.runHandler(handler, app.events.privateMessage({ text: '/连续爬塔', platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 2);
    return result.messages.map(message => message.nodes);
  };
  const original = await render();
  data = compact;
  const projected = await render();
  assert.deepEqual(projected, original);
  const view = inspectMessage(projected[0]);
  assert.match(view.text, /冷却中[\s\S]*太初归元珠/);
  assert.ok(view.commands.includes('/服用 元力丹 3'));
  assert.equal(requests.length, 2);
  for (const req of requests) {
    assert.equal(req.towerBatchBubble, 'v1');
    assert.deepEqual(req.body.arguments, {});
    assert.ok(req.idempotencyKey);
  }
  assert.throws(() => parseTongtianBatch(compact));
  assert.throws(() => parseRobotTowerBatch({ ...compact, roundCount: 1 }));
  assert.throws(() => parseRobotTowerBatch({ ...compact, events: [{ ...events[0], needPotion: undefined }] }));
});
