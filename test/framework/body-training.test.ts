import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { createTestApp, inspectMessage } from 'alemonjs/testing';
import { businessEnvelope, gameFixture } from './fixture';
import { createGameRouter } from '../../src/router';
import { parseTrainingCommand } from '../../src/response/bodyTraining/commands';
import { bubbleIssues } from '../../src/response/presentation';
import { trainingOmenNotice, trainingScreen } from '../../src/response/bodyTraining/view';
import type { TrainingView } from '../../src/response/bodyTraining/model';
import { displayAmount, displayStat } from '../../src/response/bodyTraining/model';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => {
  mock.timers.reset();
  await shutdownLogger();
});
const fixture: TrainingView = {
  unlocked: true,
  hint: '',
  stageId: 1,
  stageName: '感脉',
  realmName: '引脉',
  stageAction: '静心感脉',
  revision: 1,
  power: '30',
  progress: '0',
  limit: 15,
  overflow: '0',
  capacity: 15,
  attributes: { hp: '0', physicalDefense: '0', magicDefense: '0', antiCritRate: '0' },
  terminal: false,
  full: false,
  canBreak: false,
  tiers: [
    { multiplier: 1, cost: '15', base: '15', allowed: true },
    { multiplier: 2, cost: '30', base: '45/2', allowed: false }
  ],
  presets: [0, 0, 0, 0, 0, 0],
  ingredients: [{ itemId: 40, name: '聚灵草', power: '1', available: 4, reserved: 1 }],
  materials: [{ itemId: 40, name: '聚灵草', required: 1, available: 4 }],
  journal: []
};
const ref = 'r1_1_bt_abc_' + 'a'.repeat(24);
const bottomCommands = ['/我', '/属性面板', '/查看主线', '/我的活动', '/商店'];
for (const isPrivate of [true, false])
  test('真实路由报价、确认与回执 private=' + isPrivate, async t => {
    let liveView = fixture;
    const { app, requests } = await gameFixture(
      t,
      r => {
        let data: unknown = liveView;
        if (r.path.endsWith('preview'))
          data = {
            quoteToken: 'private quote',
            confirmationRef: ref,
            message: '核对本轮',
            before: '30',
            after: '15',
            cost: '15',
            gain: '15',
            applied: '15',
            overflow: '0'
          };
        const args = r.body.arguments;
        if (r.path.endsWith('action')) {
          if (args && typeof args === 'object' && 'selectedConversion' in args) {
            data = { action: 'convert', message: '原物转化为个人药力。', gain: '6', before: '0', after: '6', items: [{ name: '凝灵草', quantity: 3 }] };
          } else if (args && typeof args === 'object' && 'action' in args && args.action === 'choose') {
            data = { action: 'choose', message: '已记录本次应兆操作。' };
          } else {
            data = { action: 'start', message: '已开始淬炼', before: '30', after: '15' };
          }
        }
        if (r.path.endsWith('history'))
          data = {
            entries: [{ id: 11, at: '2026-12-02T10:00:00Z', receipt: { action: 'start', message: '十二时回执', cost: '15', before: '30', after: '15' } }],
            nextBefore: 11
          };
        return businessEnvelope(r.bid, data);
      },
      200,
      {},
      30_000
    );
    await app.mount({ responseRouter: app.run(createGameRouter).router });
    const send = async (text: string) => {
      const args = { platform: 'qq-bot', text };
      const r = await app.dispatch(isPrivate ? app.events.privateMessage(args) : app.events.groupMessage(args));
      assert.deepEqual(r.errors, []);
      assert.equal(r.messages.length, 1);
      const nodes = r.messages[0].nodes;
      const bold: unknown[] = [];
      const visit = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        if ('type' in node && node.type === 'MD.bold' && 'value' in node) bold.push(node.value);
        if ('type' in node && node.type === 'MD.button' && 'options' in node) {
          const opt = node.options as Record<string, unknown>;
          assert.equal(opt.autoEnter, false);
          assert.equal('show' in opt, false);
        }
        Object.values(node).forEach(visit);
      };
      visit(nodes);
      return { ...inspectMessage(nodes), bold };
    };
    liveView = { ...fixture, power: '0', attributes: { hp: '397', physicalDefense: '27', magicDefense: '27', antiCritRate: '0.52' } };
    const training = await send('/我的炼体');
    assert.match(training.text, /百脉淬身\n\n> 当前体魄：引脉 · 感脉\n> 本阶进度：0\/15/);
    assert.match(training.text, /> 当前属性：\n> 基础生命 397\n> 基础物防 27\n> 基础法防 27\n> 抗暴 0\.52%/);
    assert.deepEqual(training.bold, ['百脉淬身', '基础生命 397', '基础物防 27', '基础法防 27', '抗暴 0.52%']);
    assert.match(training.text, /\n药力余额 0 ‹备药力›\n+> 本轮至少需 15 药力/);
    assert.deepEqual(await send('/炼体'), training);
    assert.deepEqual(await send('/百脉淬身'), training);
    assert.deepEqual(training.commands, ['/百脉淬身 药力', '/百脉淬身 开始', ...bottomCommands]);
    liveView = { ...liveView, full: true, progress: '15', nextRealmName: '引脉', canBreak: true, advanceRef: ref };
    const minor = await send('/我的炼体');
    assert.match(minor.text, /突破：需要聚灵草\(4\/1\)/);
    assert.doesNotMatch(minor.text, /本轮至少需|当前成功率/);
    assert.deepEqual(minor.commands, ['/百脉淬身 药力', '/百脉淬身 确认 ' + ref, ...bottomCommands]);
    const major = {
      ...liveView,
      stageId: 4,
      stageName: '周流',
      progress: '39',
      limit: 39,
      nextRealmName: '韧筋',
      promotionSuccessRate: 100,
      materials: [{ itemId: 40, name: '聚灵草', required: 8, available: 8 }, { itemId: 41, name: '筑基丹', required: 1, available: 1 }]
    };
    liveView = major;
    const promotion = await send('/我的炼体');
    assert.match(promotion.text, /晋级：需要聚灵草\(8\/8\)、筑基丹\(1\/1\)/);
    assert.match(promotion.text, /当前成功率：100%/);
    assert.match(promotion.text, /‹晋级›/);
    assert.deepEqual(promotion.commands, ['/百脉淬身 药力', '/百脉淬身 确认 ' + ref, ...bottomCommands]);
    liveView = { ...major, canBreak: false, realmReached: false, requiredCultivation: '筑基' };
    const gated = await send('/我的炼体');
    assert.match(gated.text, /修为要求：筑基/);
    assert.deepEqual(gated.commands, ['/百脉淬身 药力', ...bottomCommands]);
    liveView = {
      ...major,
      canBreak: false,
      materials: major.materials.map(material => ({ ...material, available: 0 }))
    };
    const missing = await send('/我的炼体');
    assert.match(missing.text, /晋级：需要聚灵草\(0\/8\)、筑基丹\(0\/1\)/);
    assert.deepEqual(missing.commands, ['/百脉淬身 药力', ...bottomCommands]);
    liveView = { ...fixture, startRefs: { 1: ref } };
    const overview = await send('/百脉淬身 身况');
    assert.deepEqual(await send('/百脉淬身 炉况'), overview);
    assert.ok(overview.commands.includes('/百脉淬身 开始'));
    assert.match(overview.text, /感脉/);
    const tiers = await send('/百脉淬身 开始');
    assert.deepEqual(await send('/百脉淬身 开炉档位'), tiers);
    assert.ok(tiers.commands.includes('/百脉淬身 确认 ' + ref));
    assert.match(tiers.text, /选择淬炼消耗\n+每轮固定1分钟\n+> 正常 · 耗药力 15 · 进度 15 ‹选择›/);
    assert.doesNotMatch(tiers.text, /加量 ·/);
    const supply = await send('/百脉淬身 药力');
    assert.match(supply.text, /^(@test-user\n)?百脉淬身 · 备药\n/);
    assert.match(supply.text, /聚灵草 · 单份 1 药力 · 剩余 4 ‹转化›/);
    assert.ok(supply.commands.includes('/百脉淬身 转化 40 1'));
    assert.ok(!supply.commands.includes('/百脉淬身 领药'));
    const beforeGift = requests.length;
    await send('/百脉淬身 领药');
    assert.equal(requests.length, beforeGift);
    const converted = await send('/百脉淬身 转化 90 3');
    assert.match(converted.text, /> 已消耗 凝灵草 ×3\n> 获得药力：6\n> 药力 0 → 6/);
    assert.deepEqual(requests.at(-1)?.body.arguments, { selectedConversion: { itemId: 90, quantity: 3 } });
    const quote = await send('/百脉淬身 开始 1 1');
    assert.match(quote.text, /30 → 15/);
    assert.match(quote.text, /本轮扣药力 15 · 基础进度 15/);
    assert.deepEqual(requests.at(-1)?.body.arguments, { action: 'start', stageId: 1, multiplier: 1 });
    assert.ok(quote.commands.includes('/百脉淬身 确认 ' + ref));
    const result = await send('/百脉淬身 确认 ' + ref);
    assert.match(result.text, /已开始淬炼/);
    assert.deepEqual(requests.at(-1)?.body.arguments, { confirmationRef: ref });
    const omenReceipt = await send('/百脉淬身 应兆 91 右');
    assert.match(omenReceipt.text, /百脉淬身 · 操作回执\n+> 已记录本次应兆操作。\n+‹我的炼体›/);
    const choice = requests.at(-1)!;
    assert.equal(choice.path, '/api/v2/robot/business/bodyTraining.action');
    assert.ok(choice.idempotencyKey);
    assert.deepEqual(choice.body.arguments, { action: 'choose', sessionId: 91, choice: 1, requestKey: choice.idempotencyKey });
    const count = requests.length;
    await send('/百脉淬身 确认 ' + ref + ' 2');
    assert.equal(requests.length, count);
    const book = await send('/百脉淬身 账本');
    assert.ok(book.commands.includes('/百脉淬身 账单 12 1 11'));
    assert.ok(book.commands.includes('/百脉淬身 账本 11'));
    const bill = await send('/百脉淬身 账单 12 1 11');
    assert.match(bill.text, /十二时回执/);
    assert.deepEqual(requests.at(-1)?.body.arguments, { before: 12 });
  });
test('每个状态卡限制、转化校验与圆满关口', async t => {
  const app = createTestApp({ config: { 'qq-bot': { app_id: '100017' } } });
  t.after(() => app.dispose());
  assert.equal(displayAmount(22.5), '22.5');
  assert.equal(displayAmount('1/3000000000000000000000000000000000'), '<0.001');
  assert.equal(displayStat('antiCritRate', '180/11'), '≈16.36%');
  assert.equal(displayStat('hp', '60001/2'), '30,000');
  for (const pane of ['身况', '开始', '药力', '关材', '预设', '淬身谱', '回执'] as const) {
    assert.deepEqual(
      app.run(() => bubbleIssues(trainingScreen(fixture, pane, 1))),
      []
    );
  }
  assert.equal(parseTrainingCommand('/百脉淬身 转化 40 2 40 1').kind, 'invalid');
  assert.deepEqual(parseTrainingCommand('/百脉淬身 留药 40 0'), { kind: 'preview', input: { action: 'reserve', items: [{ itemId: 40, quantity: 0 }] } });
  const full = { ...fixture, full: true, progress: '15', overflow: '3/2', canBreak: true };
  assert.ok(!JSON.stringify(trainingScreen(full, '身况', 1)).includes('选择淬炼倍率'));
  assert.ok(JSON.stringify(trainingScreen(full, '关材', 1)).includes('突破 1'));
  assert.ok(!JSON.stringify(trainingScreen({ ...fixture, unlocked: false }, '药力', 1)).includes('转化'));
});

test('跨关应兆按实际结算点数展示，新旧历史各按其原始单位', async t => {
  const baseOutcome = { baseProgress: '15', bonusProgress: '0', gain: '15', applied: '1', overflow: '14', refund: '3/2' };
  const current = {
    ...fixture,
    limit: 22.5,
    capacity: 22.5,
    progress: '43/2',
    session: {
      id: 7,
      startsAt: '2026-12-01T00:00:00Z',
      revealAt: '2026-12-01T06:00:00Z',
      endsAt: '2030-12-01T12:00:00Z',
      cost: '15',
      baseProgress: '15',
      omenName: '指节轻叩',
      choices: ['收锤留药', '重叩第三声'],
      outcomes: ['实响', '空响'],
      chanceA: 40,
      projections: [
        [baseOutcome, baseOutcome],
        [
          { ...baseOutcome, bonusProgress: '3/2', gain: '33/2', overflow: '31/2', refund: '0' },
          { ...baseOutcome, refund: '3/4' }
        ]
      ]
    }
  };
  const newest = {
    action: 'settle',
    message: '新一轮收功',
    stageId: 1,
    sessionId: 8,
    progressUnit: 'standard-power',
    baseProgress: '15',
    bonusProgress: '3/2',
    gain: '33/2',
    applied: '15',
    overflow: '3/2',
    refund: '0',
    before: '1',
    after: '1'
  };
  const oldest = {
    action: 'settle',
    message: '上一轮收功',
    stageId: 1,
    sessionId: 7,
    gain: '440',
    applied: '400',
    overflow: '40',
    refund: '0',
    before: '1',
    after: '1'
  };
  const history = {
    entries: [
      { id: 2, at: '2026-12-02T12:00:00Z', receipt: newest },
      { id: 1, at: '2026-12-01T12:00:00Z', receipt: oldest }
    ]
  };
  const views = {
    ongoing: current,
    settled: { ...fixture, full: true, progress: '15', overflow: '3/2', lastSettlement: newest, lastReceipt: newest },
    later: { ...fixture, lastSettlement: newest, lastReceipt: { action: 'convert' } },
    legacy: { ...fixture, lastReceipt: oldest }
  };
  let state: keyof typeof views = 'ongoing';
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, r.path.endsWith('history') ? history : views[state]));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  async function send(text: string) {
    const res = await app.dispatch(app.events.groupMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(res.errors, []);
    return inspectMessage(res.messages[0].nodes);
  }
  const screen = await send('/百脉淬身 身况');
  assert.match(screen.text, /药力行至半途，体内出现「指节轻叩」的异象。/);
  assert.match(screen.text, /‹收锤留药›\s*‹重叩第三声›/);
  assert.doesNotMatch(screen.text, /本阶进度|异象额外进度|返药力|40%/);
  const active = await send('/我的炼体');
  assert.match(active.text, /‹应兆消息›/);
  assert.ok(active.commands.includes('/百脉淬身 身况'));
  assert.doesNotMatch(active.text, /最近收功/);
  for (const step of ['settled', 'later'] as const) {
    state = step;
    const home = await send('/我的炼体');
    assert.equal(home.text.match(/最近收功 · 第 8 轮/g)?.length, 1);
    assert.match(home.text, /实得进度 16.5 · 本阶生效 15 · 待突破结余 1.5/);
  }
  state = 'legacy';
  const legacyHome = await send('/我的炼体');
  assert.match(legacyHome.text, /最近收功 · 第 7 轮/);
  assert.match(legacyHome.text, /旧版单位记录/);
  const push = app.run(() => inspectMessage(trainingOmenNotice(current.session) ?? []));
  assert.match(push.text, /半途显兆/);
  assert.doesNotMatch(push.text, /已入账属性|异象额外进度|返药力|40%/);
  assert.ok(push.commands.includes('/百脉淬身 应兆 7 左'));
  assert.ok(push.commands.includes('/百脉淬身 应兆 7 右'));
  const book = await send('/百脉淬身 账本');
  assert.match(book.text, /440 旧版进度/);
  const bill = await send('/百脉淬身 账单 3 1 2');
  assert.match(bill.text, /基础进度 15 · 异象额外进度 1.5/);
  assert.match(bill.text, /实得进度 16.5 · 本阶生效 15 · 待突破结余 1.5/);
  const old = await send('/百脉淬身 账单 3 1 1');
  assert.match(old.text, /此笔进度按当时的旧版单位记录/);
  assert.doesNotMatch(old.text, /异象额外进度/);
});
