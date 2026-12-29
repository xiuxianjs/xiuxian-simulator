import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { shutdownLogger } from 'alemonjs';
import { goTestFixture } from '../helpers/go-fixture.mjs';
import { businessEnvelope, gameFixture } from './fixture';
import { parseWorldBossChallenge } from '../../src/api/bot/world-boss-challenge';
import { parseRobotWorldBossChallenge } from '../../src/api/bot/world-boss-challenge-robot-query';
import handler from '../../src/response/worldBoss/challenge/res';

after(() => shutdownLogger());

const output = goTestFixture(['test', './internal/httpapi', '-run', '^TestRobotBusinessWorldBossChallengeAttemptsPartialAndReplay$', '-v', '-count=1'], {
  cwd: fileURLToPath(new URL('../../../xiuxian-game-server/', import.meta.url)), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024
}).toString();
const full = [...output.matchAll(/ROBOT_WORLD_BOSS_CHALLENGE_RESPONSE=[^|]+\|player\|(.+)/g)]
  .map(match => JSON.parse(match[1]).data.data).filter(value => value?.outcome === 'result');
const bubbles = [...output.matchAll(/WORLD_BOSS_BUBBLE=(.+)/g)].map(match => JSON.parse(match[1]).data.data);

assert.equal(full.length, 3);
assert.equal(bubbles.length, full.length);
for (const [index, original] of full.entries()) {
  const compact = bubbles[index];
  const all = original.mode === 'all';
  const text = all ? '/挑战凶兽 全部' : '/挑战凶兽';

  for (const privateChat of [false, true]) {
    test(`凶兽挑战 ${index} ${privateChat ? '私聊' : '群聊'} 精简前后气泡和回忆一致`, async t => {
      let data = original;
      const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data));
      const render = async () => {
        const options = { text, platform: 'qq-bot' };
        const result = await app.runHandler(handler, privateChat ? app.events.privateMessage(options) : app.events.groupMessage(options));
        assert.deepEqual(result.errors, []);
        assert.ok(result.messages.length);
        return result.messages.map(message => message.nodes);
      };
      const expected = await render();
      data = compact;
      const actual = await render();
      assert.deepEqual(actual, expected);
      assert.ok(JSON.stringify(actual).includes(all ? original.data.rounds[0].logId : original.data.logId));
      assert.equal(requests.length, 2);
      for (const req of requests) {
        assert.equal(req.bossBubble, 'v1');
        assert.deepEqual(req.body.arguments, { mode: original.mode });
        assert.ok(req.idempotencyKey);
      }
      assert.throws(() => parseWorldBossChallenge(compact.data, all));
    });
  }
}

test('凶兽伤害保留大整数，拒绝场次不符的气泡', () => {
  const single = bubbles.find(entry => entry.mode === 'single');
  const batch = bubbles.find(entry => entry.mode === 'all');
  const damage = 9007199254740993n;
  const result = parseRobotWorldBossChallenge({ ...single, data: { ...single.data, damageDealt: damage } });
  assert.equal(result.outcome, 'result');
  assert.equal(result.data.damageDealt, damage);
  assert.throws(() => parseRobotWorldBossChallenge({ ...batch, data: { ...batch.data, attemptsUsed: 999 } }));
});
