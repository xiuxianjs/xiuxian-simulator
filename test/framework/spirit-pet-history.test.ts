import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('灵宠历史分页及只读详情保留寿尽和吞噬结果', async t => {
  const pet = {
    id: 15, displayName: '赤纹狐', state: 'dead', realmName: '筑基初期', remainingSeconds: 0,
    bloodline: 1, rank: 0, affection: 500, relation: '羁绊', cultivationGainPercent: 120,
    endedAt: '2026-12-05T00:00:00Z', deathClearedSelection: true, canRevive: true
  };
  const devoured = { ...pet, id: 16, displayName: '金甲鹿', state: 'devoured', canRevive: false };
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.history':
        return businessEnvelope(request.bid, {
          page: 2, pages: 2, total: 8, pets: [pet, devoured].map(({ id, displayName, state, endedAt, canRevive }) => ({ id, displayName, state, endedAt, canRevive }))
        });
      case 'spirit-pet.detail':
        return businessEnvelope(request.bid, (request.body.arguments as { petId: number }).petId === 15 ? pet : devoured);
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
  assert.equal(requests[0].storagePage, 'v1');
  assert.deepEqual(requests[0].body.arguments, { page: 2 });
  const link = '/灵宠详情 15 历史 2';
  assert.ok(history.commands.includes(link));
  const detail = await dispatch(link);
  assert.match(detail.text, /状态：已寿尽/);
  assert.match(detail.text, /结束时间：/);
  assert.doesNotMatch(detail.text, /好感|羁绊|喂养|剩余寿命|出战选择|先天血脉/);
  assert.ok(detail.commands.includes('/灵宠复活 15'));
  assert.ok(detail.commands.includes('/灵宠历史 2'));
  assert.ok(detail.commands.every(command => !/灵宠(迁移|出战|培养|突破)/.test(command)));
  assert.equal(requests[1].storagePage, undefined);
  assert.deepEqual(requests[1].body.arguments, { petId: 15 });

  const swallowed = await dispatch('/灵宠详情 16 历史 2');
  assert.match(swallowed.text, /已吞噬[\s\S]+结束时间/);
  assert.doesNotMatch(swallowed.text, /好感|羁绊|喂养|剩余寿命/);
  assert.deepEqual(swallowed.commands, ['/灵宠历史 2']);
});
