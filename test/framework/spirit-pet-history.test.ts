import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('灵宠历史分页及只读详情保留寿尽和吞噬结果', async t => {
  const pet = {
    id: 15, displayName: '赤纹狐', state: 'dead', realmName: '筑基初期', remainingSeconds: 0,
    bloodline: 1, rank: 0, affection: 0, relation: '陌生', endedAt: '2026-12-05T00:00:00Z', deathClearedSelection: true
  };
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.history':
        return businessEnvelope(request.bid, {
          page: 2, pages: 2, total: 8, pets: [pet, { ...pet, id: 16, displayName: '金甲鹿', state: 'devoured', deathClearedSelection: false }]
        });
      case 'spirit-pet.detail':
        return businessEnvelope(request.bid, pet);
      default:
        throw new Error(`unexpected operation ${request.path}`);
    }
  });
  await app.mount({ responseRouter: router });
  const dispatch = async (text: string) => {
    const run = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(run.errors, []);
    assert.equal(run.messages.length, 1);
    return run.messages[0];
  };

  const history = await dispatch('/灵宠历史 2');
  assert.match(history.text, /赤纹狐[\s\S]+已寿尽/);
  assert.doesNotMatch(history.text, /出战选择已清除/);
  assert.match(history.text, /金甲鹿[\s\S]+已吞噬/);
  assert.ok(history.commands.includes('/灵宠历史 1'));
  assert.deepEqual(requests[0].body.arguments, { page: 2 });
  const link = '/灵宠详情 15 历史 2';
  assert.ok(history.commands.includes(link));
  const detail = await dispatch(link);
  assert.match(detail.text, /状态：已寿尽/);
  assert.match(detail.text, /结束时间：/);
  assert.match(detail.text, /出战选择已清除/);
  assert.doesNotMatch(detail.text, /剩余寿命/);
  assert.ok(detail.commands.includes('/灵宠历史 2'));
  assert.ok(detail.commands.every(command => !/灵宠(迁移|出战|培养|突破)/.test(command)));
  assert.deepEqual(requests[1].body.arguments, { petId: 15 });
});
