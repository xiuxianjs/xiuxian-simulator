import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('队伍比试把队伍模式交给服务端并展示邀请的站位和接受入口', async t => {
  const reference = `r1_2_si_mj000001_${'a'.repeat(24)}`;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, undefined, [{
    title: '比试邀请', heading: '',
    text: '甲　2 人 · 1 灵宠\n站位：1 号 甲 · 4 号 赤纹狐\n站位：3 号 甲队友\n乙　2 人 · 1 灵宠',
    buttons: [{ label: '接受比试', command: `/比试接受 ${reference}` }, { label: '返回队伍', command: '/我的队伍' }],
    advice: []
  }]));
  await app.mount({ responseRouter: router });

  const result = await app.dispatch(app.events.groupMessage({ text: '/队伍比试 2', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].path, '/api/v2/robot/business/pvp.spar');
  assert.deepEqual(requests[0].body.arguments, { targetUid: '2', targetBid: null, suggestTargets: false, team: true });
  assert.equal(result.messages.length, 1);
  assert.match(result.messages[0].text, /站位：1 号 甲 · 4 号 赤纹狐/);
  assert.ok(result.messages[0].commands.includes(`/比试接受 ${reference}`));
  assert.ok(result.messages[0].commands.includes('/我的队伍'));
});

test('灵宠比试接受按钮进入比试回执并显示双方灵宠', async t => {
  const reference = `r1_2_si_mj000001_${'a'.repeat(24)}`;
  const human = { id: 'player_1', name: '甲', hp: 10, maxHp: 10, isDead: false, position: 1 };
  const pet = { ...human, id: 'pet_15', name: '赤纹狐', position: 4 };
  const { app, requests } = await gameFixture(t, request =>
    businessEnvelope(request.bid, {
      battleView: { totalRounds: 1, finalState: { sideA: [human, pet], sideB: [{ ...human, id: 'player_2', name: '乙' }, { ...pet, id: 'pet_16', name: '青羽鹰' }] } },
      battleLogId: 'spirit-pet-spar-log', winner: 'A', baseExperience: 14, experience: 14, expBonusText: '', qiCost: 10, dailyMax: 10, newCount: 1,
      proficiencyResult: { gained: true, points: 1 }
    })
  );

  await app.mount({ responseRouter: router });
  const result = await app.dispatch(app.events.groupMessage({ text: `/比试接受 ${reference}`, platform: 'qq-bot' }));

  assert.deepEqual(result.errors, []);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].path, '/api/v2/robot/business/pvp.spar-accept');
  assert.deepEqual(requests[0].body.arguments, { reference });
  assert.equal(result.messages.length, 1);
  const message = result.messages[0];

  assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  assert.match(message.text, /甲、赤纹狐 对阵 乙、青羽鹰/);
  assert.match(message.text, /消耗 10 元力/);
  assert.ok(message.commands.includes('/查看战斗过程 spirit-pet-spar-log'));
});

test('从比试进入战宠候选后可取消出战并重新邀请', async t => {
  const { app, requests } = await gameFixture(t, request =>
    businessEnvelope(request.bid, request.path.endsWith('spirit-pet.select')
      ? { pasture: { level: 1, occupied: 1, capacity: 4 } }
      : { level: 1, occupied: 1, capacity: 4, selectedPetId: 15, selectedActive: true })
  );
  await app.mount({ responseRouter: router });

  const view = await app.dispatch(app.events.privateMessage({ text: '/选择战宠 比试', platform: 'qq-bot' }));
  assert.deepEqual(view.errors, []);
  assert.equal(view.actions[view.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  const command = view.messages[0].commands.find(item => item === '/灵宠出战 取消 比试');
  assert.ok(command);

  const changed = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
  assert.deepEqual(changed.errors, []);
  assert.equal(requests[1].path, '/api/v2/robot/business/spirit-pet.select');
  assert.deepEqual(requests[1].body.arguments, { petId: 0 });
  assert.equal(changed.actions[changed.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  assert.match(changed.messages[0].text, /已取消灵宠出战/);
  assert.ok(changed.messages[0].commands.includes('/比试'));
  assert.ok(changed.messages[0].commands.includes('/灵宠面板'));
});

test('换宠回执展示两只同名灵宠、暂未生效的配置和切回入口', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
    pasture: { level: 1, occupied: 2, capacity: 4, selectedPetId: 16, selectedActive: true },
    selection: {
      previous: { id: 15, name: '赤霞' },
      current: { id: 16, name: '赤霞' },
      canRestore: true,
      inactiveLoadout: [{ slotName: '衣服', name: '青羽衣', assetId: 20, requiredRealm: '金丹初期' }],
      sets: [{ name: '青羽', count: 1, effects: [{ effect: { pieces: 2 }, active: false }] }]
    }
  }));
  await app.mount({ responseRouter: router });

  const run = await app.dispatch(app.events.privateMessage({ text: '/灵宠出战 16', platform: 'qq-bot' }));
  assert.deepEqual(run.errors, []);
  assert.equal(run.messages.length, 1);
  assert.deepEqual(requests[0].body.arguments, { petId: 16 });
  const message = run.messages[0];
  assert.match(message.text, /原出战：赤霞 #15[\s\S]+当前出战：赤霞 #16/);
  assert.match(message.text, /暂未生效：衣服 · 青羽衣 #20 · 需要金丹初期/);
  assert.match(message.text, /套装：青羽 · 生效 1 件 · 2 件效果暂未生效/);
  assert.ok(message.commands.includes('/灵宠出战 15'));
  assert.ok(message.commands.includes('/灵宠面板'));
  assert.ok(!message.commands.includes('/比试'));
});
