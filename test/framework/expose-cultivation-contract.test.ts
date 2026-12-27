import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import axios from 'axios';
import { Expose, shutdownLogger } from 'alemonjs';
import { createTestApp } from 'alemonjs/testing';
import { goTestFixture } from '../helpers/go-fixture.mjs';
import { gameExpose, GAME_EXPOSE_PROTOCOL } from '../../src/expose';
import { goalEvidence } from '../../src/agent-play/goal-evidence';

after(() => shutdownLogger());
const output = goTestFixture(['test', './internal/httpapi', '-run', '^(TestRobotBusinessRealmOverview|TestRobotBusinessSoulPathState)', '-v', '-count=1'], {
  cwd: fileURLToPath(new URL('../../../xiuxian-game-server/', import.meta.url)), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024
}).toString();
for (const [marker, action] of [['ROBOT_REALM_OVERVIEW', 'get_realm'], ['ROBOT_SOUL_STATE', 'get_soul_path']]) {
  const rows = [...output.matchAll(new RegExp(marker + '=(.+)', 'g'))].map(match => JSON.parse(match[1])).filter(row => row.status === 200 && row.state !== 'muted');
  assert.ok(rows.length > 0, marker);
  test(`${action} 对接实际服务端多状态响应`, async t => {
    const app = createTestApp({ config: { 'qq-bot': { app_id: '123' }, 'xiuxian-game': { backend: { api_url: 'https://offline.invalid', robot_auth_token: 'offline' } } } });
    t.after(() => app.dispose());
    await app.mount({ expose: gameExpose }, undefined, 'xiuxian-game');
    let current = rows[0];
    t.mock.method(axios, 'create', () => ({ request: async (request: any) => {
      if (action === 'get_realm') {
        assert.equal(request.method, 'GET', 'Planning facts must not submit advancement');
        assert.ok(['/api/v1/robot/identity', '/api/v1/players/1/realm/overview'].includes(new URL(request.url).pathname));
      }
      return { status: 200, headers: {}, data: JSON.stringify(request.url.endsWith('/robot/identity') ? { data: { bid: 'owner', account: { status: 'registered', playerId: 1 } } } : current.v1) };
    } }));
    for (current of rows) {
      const result = await app.invoke(app.events.privateMessage({ platform: 'qq-bot', userId: 'owner' }), () => Expose.create().call(GAME_EXPOSE_PROTOCOL, 'xiuxian-game', action, {}), 'ai-plugin');
      if (action === 'get_realm') {
        const review = await app.invoke(app.events.privateMessage({ platform: 'qq-bot', userId: 'owner' }), () =>
          Expose.create().call('agent.conversation.v1', 'xiuxian-game', 'review_goal', { request: '帮我提升境界', refresh: true }), 'ai-plugin');
        assert.equal(review.value.ok, result.value.ok, current.state);
        if (review.value.ok) {
          const report = review.value.data as { summary: string; steps: string[] };
          assert.ok(report.summary.includes(current.v1.data.realm.name));
          assert.ok(report.summary.includes('修为 ' + current.v1.data.experience));
          assert.ok(report.steps.includes('核对下一境界条件'));
        }
        const prepared = await app.invoke(app.events.privateMessage({ platform: 'qq-bot', userId: 'owner' }), () => goalEvidence('帮我提升境界', new Map([['get_realm', {
          name: 'expose_call', execute: args => Expose.create().call(String(args.protocol), String(args.provider), String(args.action), JSON.parse(String(args.argumentsJson)))
        }]]), { signal: new AbortController().signal }, () => false), 'ai-plugin');
        const prompt = prepared.value;
        const facts = JSON.parse(prompt.slice(prompt.indexOf('{'), prompt.lastIndexOf('}') + 1)).facts;
        const evidence = facts.find((fact: any) => fact.action === 'get_realm').result;
        assert.equal(evidence.ok, result.value.ok, current.state);
        if (result.value.ok) assert.deepEqual(evidence.data, result.value.data, 'Material deficits, eligibility and probability must survive unchanged');
        else assert.equal(evidence.error.code, result.value.error.code);
      }
      if (action === 'get_realm' && ['unsafe-material', 'unsafe-exp'].includes(current.state)) {
        assert.equal(result.value.ok, false);
        if (!result.value.ok) assert.equal(result.value.error.code, 'INVALID_OUTPUT');
        continue;
      }
      assert.equal(result.value.ok, true, current.state + ' ' + JSON.stringify(result.value));
      assert.deepEqual(result.errors, []);
      assert.deepEqual(result.messages, []);
      if (!result.value.ok) continue;
      const data = result.value.data as any;
      if (action === 'get_realm') {
        const inquiry = await app.invoke(app.events.privateMessage({ platform: 'qq-bot', userId: 'owner' }), () =>
          Expose.create().call('agent.inquiry.v1', 'xiuxian-game', 'character', {}), 'ai-plugin');
        assert.equal(inquiry.value.ok, true);
        if (inquiry.value.ok) assert.deepEqual(inquiry.value.data, {
          境界: data.realm.name, 修为: data.experience,
          突破资格: data.breakthrough.canBreak ? '具备' : '未具备', 晋升资格: data.promotion.canPromote ? '具备' : '未具备'
        });
        const outline = await app.invoke(app.events.privateMessage({ platform: 'qq-bot', userId: 'owner' }), () =>
          Expose.create().call('agent.inquiry.v1', 'xiuxian-game', 'preparation', {}), 'ai-plugin');
        // Raw overview can expose the signed legacy value. It must not create a task.
        assert.equal(outline.value.ok, current.state !== 'negative-material', current.state);
        assert.deepEqual(outline.messages, []);
        if (outline.value.ok) {
          const { tasks } = outline.value.data as { tasks: {id:string; met:boolean; detail:string; needs:string[]}[] };
          const target = data.breakthrough.nextRealm ? data.breakthrough : data.promotion;
          if (target.nextRealm) {
            assert.deepEqual(tasks.map(t => t.id), ['experience', 'materials', 'eligibility', 'advance']);
            assert.deepEqual(tasks[2].needs, ['experience', 'materials']);
            assert.equal(tasks[2].met, target.canBreak ?? target.canPromote);
            assert.equal(tasks[0].met, data.experience >= target.requiredExp);
            if (target.materialsHidden) assert.equal(tasks[1].detail, '明细未公开');
          } else assert.deepEqual(tasks, []);
        }
        assert.equal(data.playerId, 1);
        assert.equal(data.breakthrough.canBreak, current.v1.data.breakthrough.canBreak);
        assert.equal(data.promotion.canPromote, current.v1.data.promotion.canPromote);
        assert.equal(data.promotion.probability?.finalProbability, current.v1.data.promotion.probability?.finalProbability);
      } else {
        assert.equal(data.pathKey, current.v1.data.pathKey ?? undefined);
        assert.equal(data.stability, current.v1.data.stability);
        assert.deepEqual(data.panel.materials, current.v1.data.panel.materials);
        assert.equal(data.panel.nextNode?.canAdvance, current.v1.data.panel.nextNode?.canAdvance);
      }
    }
  });
}
