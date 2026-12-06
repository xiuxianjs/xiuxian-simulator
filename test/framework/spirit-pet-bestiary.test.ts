import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('万灵图展示有效加成、停用收藏和来源，可筛选已点亮种族', async t => {
  const { app } = await gameFixture(t, request => {
    assert.equal(request.path.split('/').at(-1), 'spirit-pet.bestiary');
    return businessEnvelope(request.bid, {
      activeCount: 1, lifeBonusBps: 10,
      entries: [
        { name: '赤纹狐', discovered: true, enabled: true, dungeonName: '桃花镇' },
        { name: '碧鳞蟾', discovered: true, enabled: false, dungeonName: '桃花镇' },
        { name: '青翎雀', discovered: false, enabled: true, dungeonName: '鳌山书院' }
      ]
    });
  });
  await app.mount({ responseRouter: router });

  const dispatch = async (text: string) => {
    const run = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(run.errors, []);
    assert.equal(run.messages.length, 1);
    return run.messages[0];
  };

  const all = await dispatch('/万灵图');
  assert.equal((await dispatch('/灵宠图鉴')).text, all.text);
  assert.match(all.text, /已点亮 2 种 · 有效 1 种/);
  assert.match(all.text, /生命上限：\+0\.1%/);
  assert.match(all.text, /赤纹狐[\s\S]+碧鳞蟾[\s\S]+已点亮 · 种族停用/);
  assert.match(all.text, /青翎雀[\s\S]+未点亮/);
  assert.ok(all.commands.includes('/秘境详情 鳌山书院'));
  assert.ok(all.commands.includes('/万灵图 已点亮'));
  assert.ok(all.commands.includes('/属性面板'));
  assert.ok(!all.commands.includes('/灵宠山'));

  const collected = await dispatch('/万灵图 已点亮');
  assert.match(collected.text, /碧鳞蟾/);
  assert.doesNotMatch(collected.text, /青翎雀/);
  assert.ok(collected.commands.includes('/万灵图'));
  assert.ok(collected.commands.includes('/属性面板'));
  assert.ok(!collected.commands.includes('/灵宠山'));
  const invalid = await dispatch('/万灵图 0');
  assert.ok(invalid.commands.includes('/属性面板'));
  assert.ok(!invalid.commands.includes('/灵宠山'));
});
