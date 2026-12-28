import { record } from '../../src/api/schemas/ranking-values';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('我的灵宠筛选分页、详情返回及空页入口', async t => {
  const pet = {
    id: 15, coTalent: '天毒 · 主人法术攻击 +6%', displayName: '赤纹狐', state: 'listed', realmName: '筑基初期', remainingSeconds: 120,
    bloodline: 1, rank: 0, affection: 0, relation: '陌生'
  };
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.collection':
        return businessEnvelope(request.bid, record(request.body.arguments).state === 'listed'
          ? { page: 2, pages: 2, total: 8, pets: [{ id: pet.id, displayName: pet.displayName, state: pet.state, realmName: pet.realmName, bloodline: pet.bloodline, remainingSeconds: pet.remainingSeconds, coTalent: pet.coTalent }] }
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
  assert.equal(requests[0].storagePage, 'v1');
  assert.deepEqual(requests[0].body.arguments, { state: 'listed', page: 9 });
  const link = '/灵宠详情 15 持有 已上架 2';
  assert.ok(listed.commands.includes(link));
  const detail = await dispatch(link);
  assert.match(listed.text, /共斗天赋：天毒 · 主人法术攻击 \+6%/);
  assert.match(detail.text, /共斗天赋：天毒 · 主人法术攻击 \+6%/);
  assert.ok(detail.commands.includes('/我的灵宠 已上架 2'));
  assert.ok(!detail.commands.includes('/我的上架'));
  assert.equal(requests[1].storagePage, undefined);
  assert.deepEqual(requests[1].body.arguments, { petId: 15 });
  const empty = await dispatch('/灵宠');
  assert.match(empty.text, /你还没有灵宠/);
  assert.ok(empty.commands.includes('/查看秘境'));
  assert.ok(empty.commands.includes('/秘境灵宠事件'));
  assert.ok(!empty.commands.includes('/珍宝楼'));
  assert.ok(empty.commands.includes('/灵宠山'));
  for (const message of [listed, empty]) {
    assert.doesNotMatch(message.text, /储物袋/);
    for (const entry of ['/灵宠山', '/灵宠面板', '/灵宠历史']) {
      assert.ok(message.commands.includes(entry), entry);
    }
    for (const entry of ['/我的灵宠 未入山', '/秘境列表', '/万灵图']) {
      assert.ok(!message.commands.includes(entry), entry);
    }
    assert.ok(!message.commands.includes('/珍宝楼'));
    assert.ok(message.commands.every(command => !command.includes('储物袋')));
    const keyboard = message.nodes.flatMap(node => node.type === 'ButtonGroup' || node.type === 'BT.group'
      ? node.value.map(row => row.value.map(button => button.options?.data)) : []);
    assert.deepEqual(keyboard, []);
  }
  const inMountain = await dispatch('/我的灵宠 灵宠山');
  assert.match(inMountain.text, /赤纹狐 #4[\s\S]*已入山 · 暂缓出战/);
  assert.ok(listed.commands.every(command => [...command].length <= 80));
});

test('零持有、未入山、已上架和已入山各自给出可用操作', async t => {
  const artifact = process.env.SPIRIT_PET_GUIDANCE_ARTIFACT;
  const wirePath = process.env.SPIRIT_PET_GUIDANCE_WIRE_OUTPUT;
  const wire = wirePath ? JSON.parse(readFileSync(wirePath, 'utf8')) : undefined;
  const responseRouter = artifact ? (await import(pathToFileURL(artifact).href)).default : router;
  for (const [state, availability, expected] of [
    ['empty', { pending: false, entered: false, listed: false }, '/查看秘境'],
    ['pending', { pending: true, entered: false, listed: false }, '/灵宠山 新增'],
    ['listed', { pending: false, entered: false, listed: true }, '/我的上架'],
    ['entered', { pending: false, entered: true, listed: false }, '/选择战宠']
  ] as const) {
    await t.test(state, async subtest => {
      const { app } = await gameFixture(subtest, request => {
        const operation = request.path.split('.').at(-1) ?? '';

        return businessEnvelope(request.bid, wire?.[`${state}-${operation}`] ?? {
          availability, level: 1, capacity: 4, occupied: 0, page: 1, pages: 1, total: 0, pets: []
        });
      });
      await app.mount({ responseRouter });
      const run = await app.dispatch(app.events.privateMessage({ text: '/战宠', platform: 'qq-bot' }));

      assert.deepEqual(run.errors, []);
      assert.equal(run.messages.length, 1);
      assert.ok(run.messages[0].commands.includes(expected), run.messages[0].text);
      if (state !== 'entered') {
        assert.ok(!run.messages[0].commands.includes('/选择战宠'));
      }
      if (state !== 'empty') {
        assert.doesNotMatch(run.messages[0].text, /你还没有灵宠/);
      }
    });
  }
});

test('灵宠血脉与状态、比试、替换组合筛选并保留翻页和详情返回', async t => {
  const pet = {
    id: 15, displayName: '赤纹狐', state: 'storage', realmName: '筑基初期', remainingSeconds: 120,
    bloodline: 5, rank: 0, affection: 0, relation: '陌生', canSelect: true
  };
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'spirit-pet.collection':
        if (!record(request.body.arguments).bloodline) {
          return businessEnvelope(request.bid, { page: 1, pages: 1, total: 6, pets: Array.from({ length: 6 }, (_, i) => ({ ...pet, id: i + 1 })) });
        }
        return businessEnvelope(request.bid, { page: 2, pages: 2, total: 7, pets: [{ ...pet, state: 'listed' }] });
      case 'spirit-pet.detail':
        return businessEnvelope(request.bid, pet);
      case 'spirit-pet.storage':
        if (!record(request.body.arguments).bloodline) {
          return businessEnvelope(request.bid, {
            page: 1, pages: 1, total: 8, occupied: 1, capacity: 1,
            pets: Array.from({ length: 8 }, (_, i) => ({ ...pet, id: i + 1, canMove: true }))
          });
        }
        return businessEnvelope(request.bid, { page: 2, pages: 2, total: 9, occupied: 1, capacity: 1, pets: [pet] });
      case 'spirit-pet.pasture':
        return businessEnvelope(request.bid, {
          level: 2, occupied: 6, capacity: 6, selectedPetId: 1, selectedActive: true,
          pets: [{ ...pet, id: 1, displayName: '金甲鹿', bloodline: 1 },
            ...Array.from({ length: 5 }, (_, index) => ({ ...pet, id: 15 + index }))]
        });
      default:
        throw new Error(request.path);
    }
  });
  await app.mount({ responseRouter: router });
  const dispatch = async (text: string) => {
    const run = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(run.errors, []);
    assert.equal(run.messages.length, 1);
    return run.messages[0];
  };
  const all = await dispatch('/我的灵宠 神');
  assert.deepEqual(requests.at(-1)?.body.arguments, { state: '', bloodline: 5, page: 1 });
  const listed = await dispatch(all.commands.find(c => c === '/我的灵宠 已上架 神')!);
  assert.deepEqual(requests.at(-1)?.body.arguments, { state: 'listed', bloodline: 5, page: 1 });
  assert.match(listed.text, /已上架 · 神血脉[\s\S]*赤纹狐 #15 〔神〕/);
  assert.ok(listed.commands.includes('/我的灵宠 已上架 神 1'));
  const detail = await dispatch(listed.commands.find(c => c.startsWith('/灵宠详情'))!);
  assert.ok(detail.commands.includes('/我的灵宠 已上架 神 2'));
  const pending = await dispatch('/灵宠山 替换 神 2');
  assert.deepEqual(requests.at(-1)?.body.arguments, { bloodline: 5, page: 2 });
  assert.ok(pending.commands.includes('/灵宠山 替换 神 1'));
  const pendingDetail = await dispatch(pending.commands.find(c => c.startsWith('/灵宠详情'))!);
  assert.ok(pendingDetail.commands.includes('/灵宠山 替换 神 2'));
  const choices = await dispatch('/选择战宠 比试 神');
  assert.match(choices.text, /当前出战：金甲鹿 #1/);
  assert.doesNotMatch(choices.text, /赤纹狐 #19/);
  const second = await dispatch(choices.commands.find(c => c === '/选择战宠 比试 神 2')!);
  assert.ok(second.commands.includes('/灵宠出战 19 比试'));
  const menu = await dispatch(choices.commands.find(c => c.endsWith(' 筛选'))!);
  assert.ok(menu.commands.includes('/选择战宠 比试 神 1'));
  const empty = await dispatch(menu.commands.find(c => c === '/选择战宠 比试 奇')!);
  assert.match(empty.text, /暂无奇血脉灵宠/);
  assert.ok(empty.commands.includes('/选择战宠 比试'));
  for (const command of ['/我的灵宠', '/灵宠山 新增']) {
    const full = await dispatch(command);
    assert.equal(full.commands.length, 10);
    const filters = await dispatch(full.commands.find(c => c.endsWith(' 筛选'))!);
    assert.ok(filters.commands.includes(`${command} 神`));
    assert.ok(filters.commands.includes(`${command} 1`));
    assert.ok(filters.commands.every(c => [...c].length <= 80));
  }
});
