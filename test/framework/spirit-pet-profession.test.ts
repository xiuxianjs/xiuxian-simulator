import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('灵宠师默认可查，修炼前只能查看开放条件', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
    rank: 1, experience: 0, nextRankExperience: 120, maxExperience: 420, dailyExperience: 20,
    earnedToday: false, pastureOpen: false, capacity: 0
  }));
  await app.mount({ responseRouter: router });
  const run = await app.dispatch(app.events.privateMessage({ text: '/灵宠师', platform: 'qq-bot' }));
  assert.deepEqual(run.errors, []);
  assert.equal(run.messages.length, 1);
  assert.ok(requests[0].path.endsWith('spirit-pet.profession'));
  const message = run.messages[0];
  assert.match(message.text, /等级：一阶[\s\S]+职业经验：0\/120[\s\S]+筑基初期开放/);
  assert.ok(message.commands.includes('/我的境界'));
  assert.ok(!message.commands.includes('/扩建灵宠山'));
});

test('培养达到二阶即时展示经验和扩建资格', async t => {
  const profession = {
    rank: 2, experience: 120, nextRankExperience: 420, maxExperience: 420, dailyExperience: 20,
    earnedToday: true, pastureOpen: true, capacity: 4,
    nextExpansion: { capacity: 6, requiredExperience: 120, missingExperience: 0, spiritStones: 4800, unlocked: true }
  };
  const reference = 'r1_1_st_m1_1234567890abcdef12345678';
  const { app } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.profession': return businessEnvelope(request.bid, profession);
      case 'spirit-pet.training-confirm': return businessEnvelope(request.bid, {
        professionExperienceGained: 20, pasture: { profession },
        training: { input: { kind: 'feed', petId: 15 }, before: 0, after: 20, goal: 600 }
      });
      default: throw new Error(`unexpected operation ${request.path}`);
    }
  });
  await app.mount({ responseRouter: router });
  const dispatch = async (text: string) => {
    const run = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(run.errors, []);
    assert.equal(run.messages.length, 1);
    return run.messages[0];
  };
  const receipt = await dispatch(`/确认灵宠培养 ${reference}`);
  assert.match(receipt.text, /灵宠师经验：\+20 · 120\/420[\s\S]+可扩建：4 位 → 6 位/);
  assert.ok(receipt.commands.includes('/扩建灵宠山'));
  assert.ok(receipt.commands.includes('/灵宠师'));
  const panel = await dispatch('/灵宠师');
  assert.match(panel.text, /等级：二阶[\s\S]+今日已获得[\s\S]+灵宠山：4 个饲养位[\s\S]+费用：4800 灵石/);
  assert.ok(panel.commands.includes('/扩建灵宠山'));
});
