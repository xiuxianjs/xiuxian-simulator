import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { parseMeditationStart, parseMeditationEnd, parseMeditationStartBubble, parseMeditationEndBubble } from '../../src/api/bot/meditation';
import start from '../../src/response/meditation/start/res';
import end from '../../src/response/meditation/end/res';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

const summary = { baseExperience: 40, bonusExperience: 47, totalExperience: 87, totalQi: 21, boostCost: 350, effects: ['「灵根」修为 +20%'] };
const common = { success: true, elapsedText: '3小时44分钟', summary };
const bonus = { maxDurationMinutes: 7200, qiBonusRate: 0.3, expBonusRate: 0.1 };
const full = { ...common, ...bonus, hasSeclusionPassBonus: true, message: '闭关', elapsedMinutes: 224, bonusLine: '' };
const boost = { enabled: true, multiplier: 1.5 };
const insightChanceText = '感悟概率 27.5%';
const notices = { rewardNotice: '已计入本轮收益', experienceCapReached: true };
const compactStart = { ...common, bubble: 'start-v1', boost, insightChanceText };
const compactEnd = { ...common, bubble: 'end-v1', ...notices };
const fullStart = {
  ...full, insightChanceText, alreadyMeditating: true, qiSoFar: 21, expSoFar: 87, dailyRemaining: 179, maxDurationHours: 120, passPreview: bonus,
  config: { QI_PER_INTERVAL: 1, INTERVAL_MINUTES: 15, DAILY_QI_CAP: 200, EXP_PER_ENERGY: 1, EXP_RECOVERY_EFFICIENCY: 1, RECOVERED_MENTAL_PER_INTERVAL: 3, EXP_PER_INTERVAL: 3, MAX_DURATION_MINUTES: 2880 },
  boost: { ...boost, budgetMinutes: 480, reservedStone: 800, consumedStone: 0, refundedStone: 0 }
};
const fullEnd = { ...full, ...notices, qiGained: 21, expGained: 87, recoveredMental: 42, totalQi: 200, dailyQiGained: 21, dailyQiCap: 200, minimumRewardMinutes: 15 };

test('气泡只接受同一操作的完整汇总，原接口保留严格校验', () => {
  assert.throws(() => parseMeditationStart(compactStart));
  assert.throws(() => parseMeditationEnd(compactEnd));
  assert.throws(() => parseMeditationEndBubble(compactStart));
  assert.throws(() => parseMeditationStartBubble(compactEnd));
  assert.throws(() => parseMeditationStartBubble({ ...compactStart, summary: { ...summary, totalExperience: 88 } }));
  assert.throws(() => parseMeditationEndBubble({ ...compactEnd, summary: undefined }));
});

for (const [op, text, handler, original, compact] of [
  ['meditation.start', '/闭关', start, fullStart, compactStart],
  ['meditation.end', '/出关', end, fullEnd, compactEnd]
] as const) {
  for (const group of [true, false]) {
    test(`${op} 新旧回执气泡与按钮一致 group=${group}`, async t => {
      let data: unknown = original;
      const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
      const run = async () => {
        const input = { text, platform: 'qq-bot' };
        const result = await app.runHandler(handler, group ? app.events.groupMessage(input) : app.events.privateMessage(input));
        assert.deepEqual(result.errors, []);
        assert.equal(result.messages.length, 1);
        const view = inspectMessage(result.messages[0].nodes);
        assert.match(view.text, /累计修为：87/);
        assert.match(view.text, op === 'meditation.start' ? /感悟概率 27.5%/ : /修为积累上限/);
        return { text: view.text, commands: view.commands };
      };
      const before = await run();
      data = compact;
      assert.deepEqual(await run(), before);
      const calls = requests.filter(r => r.path.endsWith('/business/' + op));
      assert.equal(calls.length, 2);
      for (const call of calls) {
        assert.equal(call.meditationBubble, 'v1');
        assert.deepEqual(call.body.arguments, op === 'meditation.start' ? { boostHours: 0 } : {});
      }
    });
  }
}
