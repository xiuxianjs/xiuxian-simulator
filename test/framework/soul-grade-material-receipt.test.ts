import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createMarkdownText } from '../../node_modules/@alemonjs/qq-bot/lib/format.js';
import grade from '../../src/response/soulArtifact/gradeUp/res';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });

// Sanitized shape of the 2026-10-25 production refusal: no data property,
// empty title/heading, a text block, false settlement flags and complete entry.
for (const explicit of [false, true]) {
  test(`同名不同品材料不足原回执保留，不变成结果未知：explicit=${explicit}`, async t => {
    const reason = '需要 3 个同名灵器本命物，当前只有 0 个';
    const { app, requests } = await gameFixture(t, request => ({
      success: false, branch: 'business',
      middleware: {
        outcome: 'allow', reason: 'ALLOWED',
        identity: { bid: request.bid, account: { status: 'registered', playerId: 1 } },
        replies: [{ text: reason, title: '', heading: '', advice: [], buttons: [], blocks: [{ text: reason, quoted: false }] }],
        contextWarnings: [],
        mute: { muted: false, claimed: false, replyCount: 0, muteTtlSeconds: -2, muteUnlockTime: '', replyTtlSeconds: -2 },
        entry: { agreements: [{ type: 'terms', index: 1, title: '游戏使用协议许可及服务协议' }, { type: 'privacy', index: 2, title: '游戏隐私政策' }, { type: 'children', index: 3, title: '游戏儿童个人信息保护规则及监护人须知' }], maintenance: { disabled: false }, routeAllowed: true, resourcesSettled: false, agreementAccepted: true, nativeComebackProcessed: false }
      }
    }));
    const result = await app.runHandler(grade, app.events.groupMessage({ text: explicit ? '/本命物升品 156' : '/本命物升品', platform: 'qq-bot' }));
    assert.equal(requests.length, 2);
    assert.equal(requests[0].path, '/api/v2/robot/business/soul-artifacts.grade-upgrade');
    assert.equal(requests[1].path, '/api/v2/robot/business/soul-artifacts.grade-synthesis-preview');
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    const view = inspectMessage(message.nodes);
    assert.ok(view.text.includes('本命物 · 升品'), view.text);
    assert.ok(view.text.includes('需要：同名灵器 ×3'), view.text);
    assert.ok(view.text.includes('可用：0 件'), view.text);
    assert.ok(view.text.includes('同名且同品'), view.text);
    assert.ok(!view.text.includes('未获完整确认'), view.text);
    assert.ok(view.commands.includes('/储物袋 本命'));
    const encoded = message.nodes.filter(node => node.type === 'Markdown').map(node => createMarkdownText(node.value)).join('\n');
    const rendered = encoded.replace(/(text|show)="([^"]*)"/g, (_, key, value) => `${key}="${decodeURIComponent(value)}"`);
    assert.match(rendered, /^>.*需要：同名灵器 ×3/m);
    assert.match(rendered, /^>.*可用：0 件/m);
    assert.match(rendered, /^>.*text="\/储物袋 本命"/m);
    assert.ok(!rendered.split('\n').find(line => line.includes('text="/本命物信息"'))?.startsWith('>'));
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  });
}

for (const kind of ['success', 'unknown', 'http'] as const) {
  test(`升品气泡分层展示：${kind}`, async t => {
    const { app, requests } = await gameFixture(t, request => kind === 'http'
      ? { code: 'CONFLICT', message: '需要 3 个同名灵器本命物，当前只有 0 个' }
      : businessEnvelope(request.bid, kind === 'unknown' ? {} : {
        artifact: { id: 9, artifactId: 7, name: '天火符', gradeId: 4, level: 23 },
        consumed: 3, previousGrade: 3, newGrade: 4, previousGradeName: '灵器', newGradeName: '灵宝'
      }), kind === 'http' ? 409 : 200);
    const result = await app.runHandler(grade, app.events.privateMessage({ text: '/本命物升品 9', platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(requests.length, kind === 'http' ? 2 : 1);
    if (kind === 'http') {
      assert.equal(requests[1].path, '/api/v2/robot/business/soul-artifacts.grade-synthesis-preview');
    }
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    const view = inspectMessage(message.nodes);
    assert.ok(view.text.includes('本命物 · 升品'), view.text);
    assert.ok(view.commands.includes('/本命物信息'));
    assert.ok(view.commands.includes('/本命物详情 9'));
    assert.ok(!view.commands.some(command => command.startsWith('/本命物升品')));
    assert.ok(!view.text.includes('原回执'));
    assert.ok(!view.text.includes('核对筑灵石'));
    if (kind === 'success') {
      assert.ok(view.text.includes('「天火符」升品成功'));
      assert.ok(view.text.includes('品级：灵器 → 灵宝'));
      assert.ok(view.text.includes('消耗：同名灵器 ×3'));
    } else if (kind === 'unknown') {
      assert.ok(view.text.includes('暂未确认本次升品结果。'));
      assert.ok(view.text.includes('暂勿重复升品'));
      assert.ok(!view.text.includes('材料不足'));
      assert.ok(!view.text.includes('升品失败'));
    } else {
      assert.ok(view.text.includes('需要：同名灵器 ×3'));
      assert.ok(view.text.includes('可用：0 件'));
    }
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  });
}

const synthesisPreview = {
  mode: 'synthesis-preview',
  instanceId: 9,
  name: '天火符',
  previousGrade: 2,
  previousGradeName: '法器',
  newGrade: 3,
  newGradeName: '灵器',
  requiredQuantity: 4,
  availableQuantity: 1,
  missingQuantity: 3,
  synthesizedQuantity: 3,
  totalQuantity: 19,
  consumed: [
    { gradeId: 1, gradeName: '凡物', quantity: 18 },
    { gradeId: 2, gradeName: '法器', quantity: 1 }
  ],
  steps: [{ fromGradeId: 1, fromGradeName: '凡物', toGradeId: 2, toGradeName: '法器', quantity: 3 }],
  reference: 'r1_1_gs_abc_123',
  expiresAt: 1790000000000
};
const shortGradeReply = (bid: string) => ({
  success: false, branch: 'business',
  middleware: {
    outcome: 'allow', reason: 'ALLOWED',
    identity: { bid, account: { status: 'registered', playerId: 1 } },
    replies: [{ text: '需要 4 个同名法器本命物，当前只有 1 个', title: '', heading: '', advice: [], buttons: [], blocks: [] }],
    contextWarnings: [],
    mute: { muted: false, claimed: false, replyCount: 0, muteTtlSeconds: -2, muteUnlockTime: '', replyTtlSeconds: -2 },
    entry: { routeAllowed: true, maintenance: { disabled: false }, resourcesSettled: false, nativeComebackProcessed: false }
  }
});

test('升品材料不足时展示服务端低品合成预览，确认指令携带同一短引用', async t => {
  const { app, requests } = await gameFixture(t, request => request.path === '/api/v2/robot/business/soul-artifacts.grade-synthesis-preview'
    ? businessEnvelope(request.bid, synthesisPreview)
    : shortGradeReply(request.bid));
  const result = await app.runHandler(grade, app.events.groupMessage({ text: '/本命物升品 9', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].path, '/api/v2/robot/business/soul-artifacts.grade-upgrade');
  assert.equal(requests[1].path, '/api/v2/robot/business/soul-artifacts.grade-synthesis-preview');
  assert.deepEqual(requests[1].body.arguments, { instanceId: '9' });
  assert.equal(result.messages.length, 1);
  const message = result.messages[0];
  const view = inspectMessage(message.nodes);
  assert.ok(view.text.includes('本命物 · 合成升品确认'), view.text);
  assert.ok(view.text.includes('品级：法器 → 灵器'), view.text);
  assert.ok(view.text.includes('升品需要：同名法器 ×4'), view.text);
  assert.ok(view.text.includes('现有可用：同名法器 ×1'), view.text);
  assert.ok(view.text.includes('待合成：同名法器 ×3'), view.text);
  assert.ok(view.text.includes('合成：凡物→法器 ×3'), view.text);
  assert.ok(view.text.includes('将消耗：凡物 ×18、法器 ×1'), view.text);
  assert.ok(view.text.includes('合计消耗：19 件同名本命物'), view.text);
  assert.ok(view.commands.includes('/本命物详情 9'));
  const confirm = view.commands.find(command => command.startsWith('/本命物升品 9 r1_'));
  assert.equal(confirm, `/本命物升品 9 ${synthesisPreview.reference}`);
  assert.ok([...confirm].length <= 80);
  assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
});

test('携带合成引用的升品指令只调用确认操作并复用升品成功气泡', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {
    artifact: { id: 9, artifactId: 7, name: '天火符', gradeId: 3, level: 23 },
    consumed: 4, previousGrade: 2, newGrade: 3, previousGradeName: '法器', newGradeName: '灵器'
  }));
  const result = await app.runHandler(grade, app.events.privateMessage({ text: `/本命物升品 9 ${synthesisPreview.reference}`, platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].path, '/api/v2/robot/business/soul-artifacts.grade-synthesis-confirm');
  assert.deepEqual(requests[0].body.arguments, { reference: synthesisPreview.reference });
  assert.equal(result.messages.length, 1);
  const view = inspectMessage(result.messages[0].nodes);
  assert.ok(view.text.includes('「天火符」升品成功'));
  assert.ok(view.text.includes('品级：法器 → 灵器'));
  assert.ok(view.text.includes('消耗：同名法器 ×4'));
  assert.ok(view.commands.includes('/本命物详情 9'));
});
