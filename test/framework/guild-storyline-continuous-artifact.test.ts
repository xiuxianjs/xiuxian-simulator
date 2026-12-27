import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { goTestFixture } from '../helpers/go-fixture.mjs';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('连续主线 Go 结算与机器人产物配对', async t => {
  const artifact = process.env.XIUXIAN_STORYLINE_ARTIFACT_LIB;
  if (!artifact) {
    t.skip('传入已构建 lib 目录');
    return;
  }
  const output = goTestFixture(['test', './internal/service', '-run', '^TestGuildStorylineContinuousProgressAndReplay$', '-v', '-count=1'], {
    cwd: fileURLToPath(new URL('../../../xiuxian-game-server/', import.meta.url)),
    encoding: 'utf8'
  });
  const match = output.match(/CONTINUOUS_STORYLINE_WIRE=(\{.+\})/u);
  assert.ok(match, 'Go 未输出连续主线回执');
  const wire = JSON.parse(match[1]);
  for (const scenario of [
    { entry: 'res.js', command: '/宗门主线', payload: wire.home, values: ['7/36', '重打第7关', '第8关，明日00:00开启', '第1～7关可领，共11200灵晶'], buttons: ['/宗门主线挑战', '/领取宗门主线奖励', '/宗门主线 奖励'] },
    { entry: 'res.js', command: '/宗门主线 奖励', payload: wire.home, values: ['第1～7关可领，共11200灵晶', '第8～36关未解锁'], buttons: ['/领取宗门主线奖励', '/宗门主线'] },
    { entry: 'claimRes.js', command: '/领取宗门主线奖励 第36关', payload: { stageIndex: 36, spiritCrystal: 1600, claimedStages: [36] }, values: ['已领取第36关奖励，获得灵晶1600'], buttons: ['/宗门主线'] },
    { entry: 'challengeRes.js', command: '/宗门主线挑战', payload: wire.replay, values: ['第7关重打', '今日参与已完成', '宗门贡献：+50'], buttons: ['/宗门主线', '/宗门主线挑战'] },
    { entry: 'res.js', command: '/宗门主线', payload: wire.completedHome, values: ['36/36', '今日剩余 9/9', '共享血量：1/1', '重打第36关'], buttons: ['/宗门主线挑战', '/宗门日常', '/领取宗门主线奖励'] },
    { entry: 'res.js', command: '/宗门主线', payload: wire.exhaustedHome, values: ['36/36', '今日剩余 0/9', '明日00:00恢复'], buttons: ['/宗门日常'], unavailable: '/宗门主线挑战' },
    { entry: 'challengeRes.js', command: '/宗门主线挑战', payload: wire.finalClear, values: ['36关已全部通关', '第36关已复活', '精英掉落'], buttons: ['/宗门主线挑战'] },
    { entry: 'challengeRes.js', command: '/宗门主线挑战', payload: wire.finalReplay, values: ['第36关重打', '第36关已复活', '今日参与已完成', '宗门贡献：+50', '剩余8次'], buttons: ['/宗门主线挑战'], absent: '精英掉落' },
    { entry: 'challengeRes.js', command: '/宗门主线挑战', payload: wire.woundedReplay, values: ['第36关重打', '伤害已计入共享血量', '剩余8次'], buttons: ['/宗门主线挑战'], absent: '已复活' },
    { entry: 'res.js', command: '/宗门主线', payload: wire.realmHome, values: ['36/99', '第37关'], buttons: ['/宗门主线挑战'] },
    { entry: 'res.js', command: '/宗门主线', payload: wire.realmCompleted, values: ['99/99', '重打第99关'], buttons: ['/宗门主线挑战'] },
    { entry: 'challengeRes.js', command: '/宗门主线挑战', payload: wire.realmFinalClear, values: ['99关已全部通关', '重打第99关'], buttons: ['/宗门主线挑战'] },
    { entry: 'claimRes.js', command: '/领取宗门主线奖励 第99关', payload: wire.realmLastClaim, values: ['已领取第99关奖励，获得灵晶1600'], buttons: ['/宗门主线'] },
    { entry: 'challengeRes.js', command: '/宗门主线挑战', payload: wire.lastReplay, values: ['第7关重打', '剩余0次', '宗门贡献：+0'], buttons: ['/宗门主线'], unavailable: '/宗门主线挑战' }
  ]) {
    await t.test(scenario.entry, async subtest => {
      const { default: handler } = await import(pathToFileURL(resolve(artifact, 'response/guild/storyline', scenario.entry)).href);
      const { app } = await gameFixture(subtest, request => businessEnvelope(request.bid, scenario.payload));
      const result = await app.runHandler(handler, app.events.privateMessage({ text: scenario.command, platform: 'qq-bot' }));
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1);
      const message = result.messages[0];
      const view = inspectMessage(message.nodes);
      assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
      for (const value of scenario.values) assert.ok(view.text.includes(value), value);
      assert.ok(!view.commands.some(command => command.startsWith('/领取宗门主线奖励 ')));
      for (const button of scenario.buttons) assert.ok(view.commands.includes(button), button);
      if (scenario.unavailable) assert.ok(!view.commands.includes(scenario.unavailable), scenario.unavailable);
      if (scenario.absent) assert.ok(!view.text.includes(scenario.absent), scenario.absent);
      assert.doesNotMatch(view.text, /今日四关已全通/u);
    });
  }
});
