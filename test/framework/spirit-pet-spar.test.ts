import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { businessEnvelope, gameFixture } from './fixture';

const artifact = process.env.XIUXIAN_SPAR_ARTIFACT_LIB;
const { default: router } = artifact
  ? await import(pathToFileURL(resolve(artifact, 'router.js')).href)
  : await import('../../src/router');

after(() => shutdownLogger());

test('队伍比试直接结算不对等阵容，继续按钮仍走组队模式', async t => {
  const player = { id: 'player_1', name: '甲', hp: 10, maxHp: 10, isDead: false, position: 1 };
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
    allowed: true, realmName: '筑基', targetUid: 2,
    battle: {
      battleView: { totalRounds: 1, finalState: {
        sideA: [player, { ...player, id: 'player_3', name: '甲队友', position: 3 }, { ...player, id: 'pet_15', name: '赤纹狐', position: 4 }],
        sideB: [{ ...player, id: 'player_2', name: '乙' }]
      } },
      battleLogId: 'team-spar-log', winner: 'A', baseExperience: 14, experience: 14,
      expBonusText: '', qiCost: 10, dailyMax: 10, newCount: 1, proficiencyResult: { gained: true, points: 1 }
    }
  }));
  await app.mount({ responseRouter: router });

  const result = await app.dispatch(app.events.groupMessage({ text: '/队伍比试 2', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].path, '/api/v2/robot/business/pvp.spar');
  assert.deepEqual(requests[0].body.arguments, { targetUid: '2', targetBid: null, suggestTargets: false, team: true });
  assert.equal(result.messages.length, 2);
  const receipt = result.messages[1];
  assert.match(receipt.text, /队伍比试结果/);
  assert.match(receipt.text, /战斗类型：3v1/);
  assert.ok(receipt.commands.includes('/查看战斗过程 team-spar-log'));
  assert.ok(receipt.commands.includes('/队伍比试 2'));
  assert.ok(!receipt.commands.some(command => command.startsWith('/比试接受')));
});

test('旧比试邀请按钮跳转到直接比试，避免发起旧请求', async t => {
  const reference = `r1_2_si_mj000001_${'a'.repeat(24)}`;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {}));
  await app.mount({ responseRouter: router });
  const result = await app.dispatch(app.events.groupMessage({ text: `/比试接受 ${reference}`, platform: 'qq-bot' }));

  assert.deepEqual(result.errors, []);
  assert.equal(requests.length, 0);
  assert.equal(result.messages.length, 1);
  assert.ok(result.messages[0].commands.includes('/比试'));
  assert.ok(result.messages[0].commands.includes('/队伍比试'));
});

test('普通比试直接展示不对等阵容的结算', async t => {
  const human = { id: 'player_1', name: '甲', hp: 10, maxHp: 10, isDead: false, position: 1 };
  const pet = { ...human, id: 'pet_15', name: '赤纹狐', position: 4 };
  const { app, requests } = await gameFixture(t, request =>
    businessEnvelope(request.bid, {
      allowed: true, realmName: '筑基', targetUid: 2,
      battle: {
        battleView: { totalRounds: 1, finalState: { sideA: [human, pet], sideB: [{ ...human, id: 'player_2', name: '乙' }] } },
        battleLogId: 'spirit-pet-spar-log', winner: 'A', baseExperience: 14, experience: 14, expBonusText: '', qiCost: 10, dailyMax: 10, newCount: 1,
        proficiencyResult: { gained: true, points: 1 }
      }
    })
  );

  await app.mount({ responseRouter: router });
  const result = await app.dispatch(app.events.groupMessage({ text: '/比试 2', platform: 'qq-bot' }));

  assert.deepEqual(result.errors, []);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].path, '/api/v2/robot/business/pvp.spar');
  assert.deepEqual(requests[0].body.arguments, { targetUid: '2', targetBid: null, suggestTargets: true });
  assert.equal(result.messages.length, 2);
  const message = result.messages[1];

  assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  assert.match(message.text, /战斗类型：2v1/);
  assert.doesNotMatch(message.text, /队伍战/);
  assert.match(message.text, /消耗元力：10/);
  assert.ok(message.commands.includes('/查看战斗过程 spirit-pet-spar-log'));
  assert.ok(!message.commands.some(command => command.startsWith('/比试接受')));
});

test('旧比试战宠入口调整后可前往队伍比试', async t => {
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
  assert.equal(requests[1].petBubble, 'v1');
  assert.deepEqual(requests[1].body.arguments, { petId: 0 });
  assert.equal(changed.actions[changed.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  assert.match(changed.messages[0].text, /已取消灵宠出战/);
  assert.ok(changed.messages[0].commands.includes('/队伍比试'));
  assert.ok(!changed.messages[0].commands.includes('/比试'));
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
