import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { parseGuildStorylineBubble, parseGuildStorylineHome, parseGuildStorylinePanel } from '../../src/api/bot/guild-storyline-actions';
import handler from '../../src/response/guild/storyline/res';
import { goTestFixture } from '../helpers/go-fixture.mjs';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('宗门主线重打与奖励气泡兼容完整进度，仅展示服务端的奖励状态和金额', async t => {
  const output = goTestFixture(['test', './internal/service', '-run', '^TestGuildStorylineContinuousProgressAndReplay$', '-v', '-count=1'], {
    cwd: fileURLToPath(new URL('../../../xiuxian-game-server/', import.meta.url)),
    encoding: 'utf8'
  });
  const match = output.match(/CONTINUOUS_STORYLINE_WIRE=(\{.+\})/u);

  assert.ok(match);
  const full = JSON.parse(match[1]).home;
  const { stageRewards, milestones, ...home } = full.home;
  const rewardRows = stageRewards.map((r: { stage: number; state: string; spiritCrystal: number }) => [r.stage, r.state, r.spiritCrystal]);
  const bubble = { home, rewardRows };

  const groups = (state: string) => stageRewards.filter((r: { state: string }) => r.state === state).map((r: { stage: number }) => r.stage);
  const rewards = { stages: groups('claimable'), spiritCrystal: 11200 };
  const detail = {
    guildName: home.guildName,
    guildLevel: home.guildLevel,
    stageCount: home.stageCount,
    rewards: { ...rewards, claimed: groups('claimed'), locked: groups('locked') }
  };

  assert.deepEqual(parseGuildStorylinePanel(detail, true), parseGuildStorylinePanel(full, true));
  assert.throws(() => parseGuildStorylinePanel({ ...detail, rewards: { ...detail.rewards, locked: [] } }, true));
  assert.throws(() => parseGuildStorylinePanel({ ...detail, rewards: { ...detail.rewards, claimed: [1] } }, true));
  assert.throws(() => parseGuildStorylinePanel({ home, rewards: { stages: [1], spiritCrystal: -1 } }, false));
  assert.ok(milestones.length);
  assert.throws(() => parseGuildStorylineHome(bubble));
  assert.throws(() => parseGuildStorylineBubble({ home }));
  assert.throws(() => parseGuildStorylineBubble({ home, rewardRows: rewardRows.slice(1) }));
  assert.throws(() => parseGuildStorylineBubble({ home, rewardRows: [...rewardRows].reverse() }));
  assert.throws(() => parseGuildStorylineBubble({ home, rewardRows: [[1, 'unknown', 1], ...rewardRows.slice(1)] }));
  for (const text of ['/宗门主线', '/宗门主线 奖励']) {
    const replies: Array<{ text: string; commands: string[] }> = [];

    for (const data of [full, bubble, text.endsWith('奖励') ? detail : { home, rewards }]) {
      const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data));
      const result = await app.runHandler(handler, app.events.groupMessage({ text, platform: 'qq-bot' }));

      assert.equal(requests.length, 1);
      assert.equal(requests[0].storylinePage, text.endsWith('奖励') ? 'v1/rewards' : 'v1/home');
      assert.deepEqual(requests[0].body.arguments, {});
      assert.equal(result.messages.length, 1);
      const view = inspectMessage(result.messages[0].nodes);

      assert.match(view.text, /第1～7关可领，共11200灵晶/u);
      assert.ok(view.commands.includes('/领取宗门主线奖励'));
      replies.push({ text: view.text, commands: view.commands });
    }
    assert.deepEqual(replies[0], replies[1]);
    assert.deepEqual(replies[0], replies[2]);
  }
});
