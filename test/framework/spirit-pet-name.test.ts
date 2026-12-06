import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('暂停命名后隐藏入口，旧命名与确认指令只显示关闭回执', async t => {
  const reference = `r1_${'z'.repeat(13)}_pn_${'a'.repeat(13)}_${'f'.repeat(24)}`;
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.detail':
        return businessEnvelope(request.bid, {
          id: 15, displayName: '返祖赤纹狐', state: 'storage', bloodline: 4, rank: 0,
          canName: true, canMove: true, canPlay: true, affection: 301, relation: '亲近', remainingSeconds: 300
        });
      case 'spirit-pet.play':
        return businessEnvelope(request.bid, { play: { affection: 311, stage: '亲近', added: 10, canName: true } });
      default:
        throw new Error(`unexpected request ${request.path}`);
    }
  });
  await app.mount({ responseRouter: router });

  const dispatch = async (text: string) => {
    const run = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(run.errors, []);
    assert.equal(run.messages.length, 1);
    return run.messages[0];
  };

  for (const command of ['/灵宠详情 15', '/灵宠玩耍 15']) {
    const bubble = await dispatch(command);
    assert.ok(!bubble.commands.some(button => button.includes('命名')));
  }
  for (const command of ['/灵宠命名 15 赤霞', `/确认灵宠命名 ${reference}`]) {
    const bubble = await dispatch(command);
    assert.match(bubble.text, /灵宠命名暂未开放/);
    assert.ok(bubble.commands.includes('/灵宠山'));
  }
  assert.equal(requests.length, 2);
});
