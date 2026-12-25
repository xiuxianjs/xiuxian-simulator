import test from 'node:test';
import assert from 'node:assert/strict';
import { deadlineReport, meditationReport } from '../../src/agent-play/follow-diagnosis.ts';

const base = {
  reason: 'active', alreadyMeditating: true, elapsedMinutes: 60, expSoFar: 27,
  dailyRemaining: 1, hasSeclusionPassBonus: true, expBonusRate: 0.1,
  config: { INTERVAL_MINUTES: 15, DAILY_QI_CAP: 200 },
  observation: { startedAt: 1000, asOf: 3601000, passUntil: 3701000 }
};

test('reject stale, inconsistent and incomplete measurements, ignore new sessions', () => {
  const { sample } = meditationReport(base);
  assert.throws(() => meditationReport({ ...base, observation: undefined }));
  assert.throws(() => meditationReport({ ...base, dailyRemaining: -1 }));
  assert.throws(() => meditationReport({ ...base, hasSeclusionPassBonus: false }));
  assert.throws(() => meditationReport(base, { ...sample, at: sample.at + 1 }));
  const next = { ...base, elapsedMinutes: 15, expSoFar: 4, observation: { ...base.observation, startedAt: 2000 } };
  assert.deepEqual(meditationReport(next, sample).findings, []);
  assert.equal(meditationReport({ reason: 'not_started' }, sample).sample, undefined);
});

test('allow normal rounding, avoid attributing loss to an unverified cause', () => {
  const { sample } = meditationReport(base);
  const next = { ...base, elapsedMinutes: 75, expSoFar: 33, observation: { ...base.observation, asOf: 4501000, passUntil: 5601000 } };
  assert.deepEqual(meditationReport(next, sample).findings, []);
  const drop = meditationReport({ ...next, expSoFar: 15 }, sample);
  assert.equal(drop.findings[0].key, 'unknown');
  assert.doesNotMatch(drop.summary, /已失效/);
});

test('only current, visible events with unexpired deadlines in the next hour qualify', () => {
  const now = Date.parse('2026-12-25T04:00:00Z');
  const event = { eventId: 7, eventTitle: '冬至', startTime: '2026-12-25 10:00:00', endTime: '2026-12-25 13:00:00' };
  assert.equal(deadlineReport([event], now).validUntil, now + 3600000);
  assert.match(deadlineReport([event], now).summary, /13:00:00/);
  for (const t of [now - 1, now + 3600000]) assert.deepEqual(deadlineReport([event], t).findings, []);
  assert.deepEqual(deadlineReport([{ ...event, eventTitle: '测试礼包' }], now).findings, []);
  assert.throws(() => deadlineReport([{ ...event, endTime: '2026-12-32' }], now));
});
