import { record } from '../../src/api/schemas/ranking-values';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('我的灵宠筛选分页、详情返回及空页入口', async t => {
  const pet = {
    id: 15, displayName: '赤纹狐', state: 'listed', realmName: '筑基初期', remainingSeconds: 120,
    bloodline: 1, rank: 0, affection: 0, relation: '陌生'
  };
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.collection':
        return businessEnvelope(request.bid, record(request.body.arguments).state === 'listed'
          ? { page: 2, pages: 2, total: 8, selectedPetId: 4, selectedActive: false, pets: [pet] }
          : record(request.body.arguments).state === 'pasture'
            ? { page: 1, pages: 1, total: 1, selectedPetId: 4, selectedActive: false, pets: [{ ...pet, id: 4, state: 'pasture' }] }
            : { page: 1, pages: 1, total: 0, pets: [] });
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

  const listed = await dispatch('/我的灵宠 已上架 9');
  assert.doesNotMatch(listed.text, /灵宠 #4/);
  assert.match(listed.text, /赤纹狐[\s\S]+已上架[\s\S]+筑基初期/);
  assert.ok(listed.commands.includes('/我的灵宠 已上架 1'));
  assert.deepEqual(requests[0].body.arguments, { state: 'listed', page: 9 });
  const link = '/灵宠详情 15 持有 已上架 2';
  assert.ok(listed.commands.includes(link));
  const detail = await dispatch(link);
  assert.ok(detail.commands.includes('/我的灵宠 已上架 2'));
  assert.ok(!detail.commands.includes('/我的上架'));
  assert.deepEqual(requests[1].body.arguments, { petId: 15 });
  const empty = await dispatch('/灵宠');
  assert.match(empty.text, /暂无持有灵宠/);
  assert.ok(!empty.commands.includes('/珍宝楼'));
  assert.ok(empty.commands.includes('/灵宠山'));
  for (const message of [listed, empty]) {
    assert.doesNotMatch(message.text, /储物袋/);
    for (const entry of ['/灵宠山', '/灵宠面板', '/灵宠历史']) {
      assert.ok(message.commands.includes(entry), entry);
    }
    for (const entry of ['/我的灵宠 未入山', '/秘境列表', '/查看秘境', '/秘境灵宠事件', '/万灵图']) {
      assert.ok(!message.commands.includes(entry), entry);
    }
    assert.ok(!message.commands.includes('/珍宝楼'));
    assert.ok(message.commands.every(command => !command.includes('储物袋')));
    const keyboard = message.nodes.flatMap(node => node.type === 'ButtonGroup' || node.type === 'BT.group'
      ? node.value.map(row => row.value.map(button => button.options?.data)) : []);
    assert.deepEqual(keyboard, [['/我', '/属性面板', '/查看主线', '/我的活动', '/商店']]);
  }
  const inMountain = await dispatch('/我的灵宠 灵宠山');
  assert.match(inMountain.text, /赤纹狐 #4[\s\S]*已入山 · 暂缓出战/);
  assert.ok(listed.commands.every(command => [...command].length <= 80));
});
