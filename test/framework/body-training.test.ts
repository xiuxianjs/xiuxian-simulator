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
import { displayAmount, displayProgress, displayStat } from '../../src/response/bodyTraining/model';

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
    { multiplier: 1, cost: '30', base: '30', allowed: true },
    { multiplier: 2, cost: '60', base: '45', allowed: true }
  ],
  presets: [0, 0, 0, 0, 0, 0],
  ingredients: [{ itemId: 40, name: '聚灵草', power: '1', available: 4, reserved: 1 }],
  materials: [{ itemId: 40, name: '聚灵草', required: 1, available: 4 }],
  journal: []
};
const ref = 'r1_1_bt_abc_' + 'a'.repeat(24);
const breakthroughRef = ref.replace('_abc_', '_minor_');
const promotionRef = ref.replace('_abc_', '_major_');
const staleStartRef = ref.replace('_abc_', '_stale_');
const nextStartAt = '2026-12-05T00:00:00+08:00';
const bottomCommands = ['/我', '/属性面板', '/查看主线', '/我的活动', '/商店'];
const minorGrant = { stageId: 13, minorDiscountPercent: 20 };
const promotionGrant = { realm: 5, promotionBonus: 10 };
const ordinaryOutcome = { baseProgress: '252', bonusProgress: '0', gain: '252', applied: '252', overflow: '0', refund: '0' };
const instantSession = {
  id: 92,
  instant: true,
  startsAt: '2026-12-04T00:00:00Z',
  revealAt: '2026-12-04T00:00:00Z',
  endsAt: '2026-12-04T00:00:00Z',
  omenName: '玉蚕蜕衣',
  story: '玉蚕蜕下的薄衣上有一串细孔。你将它覆在腕上，细孔恰与平日费药的几处相合。',
  choices: ['依孔封穴', '抽丝导药'],
  projections: [
    [{ ...ordinaryOutcome, gateEffectGrant: minorGrant }, { ...ordinaryOutcome, refund: '13' }],
    [{ ...ordinaryOutcome, bonusProgress: '13', gain: '265', applied: '265' }, { ...ordinaryOutcome, bonusProgress: '20', gain: '272', applied: '272' }]
  ]
};
for (const isPrivate of [true, false])
  test('真实路由报价、确认与回执 private=' + isPrivate, async t => {
    let liveView = fixture;
    const { app, requests } = await gameFixture(
      t,
      r => {
        let data: unknown = liveView;
        const args = r.body.arguments;
        if (args && typeof args === 'object' && 'confirmationRef' in args && args.confirmationRef === staleStartRef) {
          return { code: 'BODY_DAILY_LIMIT', message: '今日已开始一次淬炼，北京时间次日零点可再次开始。', details: { nextStartAt } };
        }
        if (r.path.endsWith('preview'))
          data = {
            quoteToken: 'private quote',
            confirmationRef: ref,
            message: '核对本轮',
            before: '600',
            after: '348',
            cost: '252',
            gain: '252',
            applied: '252',
            overflow: '0'
          };
        if (r.path.endsWith('action')) {
          if (args && typeof args === 'object' && 'selectedConversion' in args) {
            data = { action: 'convert', message: '原物转化为个人药力。', gain: '6', before: '0', after: '6', items: [{ name: '凝灵草', quantity: 3 }] };
          } else if (args && typeof args === 'object' && 'action' in args && args.action === 'choose') {
            const choiceReceipt = { action: 'choose', message: '已记录本次应兆操作。' };

            data = choiceReceipt;
            if ('sessionId' in args && args.sessionId === instantSession.id) {
              liveView = { ...liveView, session: undefined, progress: '252', power: '348', gateEffects: minorGrant };
              data = {
                ...choiceReceipt,
                settlement: {
                  action: 'settle',
                  message: '玉蚕蜕衣，依孔封穴应兆，收功见蜕衣完整。',
                  stageId: 13,
                  sessionId: instantSession.id,
                  progressUnit: 'standard-power',
                  baseProgress: '252',
                  bonusProgress: '0',
                  gain: '252',
                  refund: '0',
                  before: '348',
                  after: '348',
                  gateEffectGrant: minorGrant
                }
              };
            }
          } else if (args && typeof args === 'object' && 'confirmationRef' in args &&
            (args.confirmationRef === breakthroughRef || args.confirmationRef === promotionRef)) {
            const major = args.confirmationRef === promotionRef;

            data = {
              action: 'breakthrough',
              majorPromotion: major,
              message: major ? '晋级至周天无漏 · 察漏。' : '突破至引脉 · 通经。',
              progressUnit: 'standard-power',
              ...(major ? { gateEffectsUsed: promotionGrant } : {}),
              applied: '20',
              overflow: major ? '7' : '0',
              statsBefore: { hp: '621', physicalDefense: '42', magicDefense: '42', antiCritRate: '407/500' },
              statsAfter: { hp: '1104', physicalDefense: '76', magicDefense: '76', antiCritRate: '721/500' },
              items: major
                ? [{ name: '时间法则碎片', quantity: 10 }, { name: '空间法则碎片', quantity: 10 }]
                : [{ name: '聚灵草', quantity: 2 }]
            };
          } else {
            data = {
              action: 'start',
              message: '淬炼已显兆，选择应对后立即收功。',
              progressUnit: 'standard-power',
              cost: '252',
              gain: '252',
              before: '600',
              after: '348',
              session: instantSession
            };
            liveView = { ...liveView, session: instantSession, power: '348', nextStartAt };
          }
        }
        if (r.path.endsWith('history'))
          data = {
            entries: [{ id: 11, at: '2026-12-02T10:00:00Z', receipt: { action: 'start', message: '十二时回执', cost: '15', before: '30', after: '15' } }],
            nextBefore: 11
          };
        return businessEnvelope(r.bid, data);
      },
      r => {
        const args = r.body.arguments;
        return args && typeof args === 'object' && 'confirmationRef' in args && args.confirmationRef === staleStartRef ? 409 : 200;
      },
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
      const display = inspectMessage(nodes);

      assert.doesNotMatch(display.text.replace(/\d+\.\d+%/gu, ''), /炉|留存进度|剩余留存|承接结余|结余承接|基点|≈|\d+\.\d+/u);
      assert.ok(display.commands.every(command => !command.includes('炉')));
      return { ...display, bold };
    };
    liveView = { ...fixture, power: '0', attributes: { hp: '397', physicalDefense: '27', magicDefense: '27', antiCritRate: '407/500' } };
    const training = await send('/我的炼体');
    assert.match(training.text, /百脉淬身\n\n> 当前体魄：引脉 · 感脉\n> 本阶进度：0\/15/);
    assert.match(training.text, /> 当前属性：\n> 基础生命 397\n> 基础物防 27\n> 基础法防 27\n> 抗暴率 0\.81%/);
    assert.deepEqual(training.bold, ['百脉淬身', '基础生命 397', '基础物防 27', '基础法防 27', '抗暴率 0.81%']);
    assert.match(training.text, /\n药力余额 0 ‹备药力›\n+> 本轮至少需 30 药力/);
    assert.deepEqual(await send('/炼体'), training);
    assert.deepEqual(await send('/百脉淬身'), training);
    assert.deepEqual(training.commands, ['/百脉淬身 药力', '/百脉淬身 开始', ...bottomCommands]);
    liveView = { ...liveView, full: true, progress: '15', overflow: '2', nextRealmName: '引脉', canBreak: true, advanceRef: ref, nextStartAt };
    const minor = await send('/我的炼体');
    assert.match(minor.text, /本阶进度：17\/15/);
    assert.match(minor.text, /突破：需要聚灵草\(4\/1\)/);
    assert.doesNotMatch(minor.text, /本轮至少需|当前成功率/);
    assert.deepEqual(minor.commands, ['/百脉淬身 药力', '/百脉淬身 确认 ' + ref, ...bottomCommands]);
    const major = {
      ...liveView,
      stageId: 7,
      realmName: '韧筋',
      stageName: '合劲',
      progress: '64',
      limit: 64,
      nextRealmName: '钟骨',
      promotionSuccessRate: 90,
      gateEffects: { realm: 2, promotionBonus: 10 },
      materials: [{ itemId: 42, name: '化灵露', required: 5, available: 5 }]
    };
    liveView = major;
    const promotion = await send('/我的炼体');
    assert.match(promotion.text, /晋级：需要化灵露\(5\/5\)/);
    assert.match(promotion.text, /当前成功率：90%/);
    assert.match(promotion.text, /奇遇增益：本大境晋级成功率 \+10 个百分点/);
    assert.match(promotion.text, /‹晋级›/);
    assert.deepEqual(promotion.commands, ['/百脉淬身 药力', '/百脉淬身 确认 ' + ref, ...bottomCommands]);
    liveView = { ...major, canBreak: false, realmReached: false, requiredCultivation: '金丹' };
    const gated = await send('/我的炼体');
    assert.match(gated.text, /修为要求：金丹/);
    assert.deepEqual(gated.commands, ['/百脉淬身 药力', ...bottomCommands]);
    liveView = {
      ...major,
      canBreak: false,
      materials: major.materials.map(material => ({ ...material, available: 0 }))
    };
    const missing = await send('/我的炼体');
    assert.match(missing.text, /晋级：需要化灵露\(0\/5\)/);
    assert.deepEqual(missing.commands, ['/百脉淬身 药力', ...bottomCommands]);
    liveView = { ...fixture, startRefs: { 1: ref } };
    const overview = await send('/百脉淬身 身况');
    assert.deepEqual(await send('/百脉淬身 炉况'), overview);
    assert.ok(overview.commands.includes('/百脉淬身 开始'));
    assert.match(overview.text, /感脉/);
    const tiers = await send('/百脉淬身 开始');
    assert.deepEqual(await send('/百脉淬身 开炉档位'), tiers);
    assert.ok(tiers.commands.includes('/百脉淬身 确认 ' + ref));
    assert.match(tiers.text, /选择淬炼消耗\n+每日可淬炼一次，北京时间零点刷新。\n+> 正常 · 耗药力 30 · 进度 30 ‹选择›/);
    assert.match(tiers.text, /加量 · 耗药力 60 · 进度 45 · 暂不可选\n/);
    const displayTiers = [
      ['正常', 1, 40, 40],
      ['加量', 2, 80, 60],
      ['浓郁', 4, 160, 80],
      ['激烈', 8, 320, 120],
      ['剧烈', 16, 640, 160]
    ] as const;
    const startRefs = Object.fromEntries(displayTiers.map(([, multiplier]) => [multiplier, ref.replace('abc', String(multiplier))]));
    liveView = {
      ...fixture,
      stageId: 2,
      stageName: '引息',
      limit: 21,
      power: '640',
      tiers: displayTiers.map(([, multiplier, cost, base]) => ({ multiplier, cost: String(cost), base: String(base), allowed: true })),
      startRefs
    };
    const openTiers = await send('/百脉淬身 开始');
    for (const [label, , cost, base] of displayTiers) {
      assert.ok(openTiers.text.includes(`> ${label} · 耗药力 ${cost} · 进度 ${base} ‹选择›`));
    }
    assert.deepEqual(openTiers.commands, [
      ...displayTiers.map(([, multiplier]) => '/百脉淬身 确认 ' + startRefs[multiplier]),
      '/我的炼体',
      ...bottomCommands
    ]);
    liveView = { ...liveView, power: '40', startRefs: { 1: startRefs[1] } };
    const limitedTiers = await send('/百脉淬身 开始');
    assert.match(limitedTiers.text, /剧烈 · 耗药力 640 · 进度 160 · 暂不可选/);
    assert.deepEqual(limitedTiers.commands, ['/百脉淬身 确认 ' + startRefs[1], '/我的炼体', ...bottomCommands]);
    const supplyItems = [
      ['元灵果', 418],
      ['紫心果', 19],
      ['玉髓芝', 56],
      ['紫猴花', 42],
      ['天灵果', 6]
    ] as const;
    liveView = {
      ...liveView,
      power: '1157/2',
      ingredients: [
        ...supplyItems.map(([name, available], index) => ({ itemId: 40 + index, name, power: '3', available, reserved: 0 })),
        ...Array.from({ length: 10 }, (_, index) => ({ itemId: 45 + index, name: '聚灵草', power: '1', available: 4, reserved: 0 }))
      ]
    };
    const supply = await send('/百脉淬身 药力');
    assert.match(supply.text, /^(@test-user\n)?百脉淬身 · 备药\n/);
    assert.match(supply.text, /> 药力余额 579\n/);
    assert.deepEqual(supply.bold, ['百脉淬身 · 备药', '药力余额 579']);
    for (const [name, available] of supplyItems) {
      assert.ok(supply.text.includes(`> ${name} · 单份 3 药力 · 剩余 ${available} ‹转化›`));
    }
    assert.match(supply.text, /第1\/3页 · 共15条\s+‹下一页›/);
    assert.deepEqual(supply.commands, [
      ...supplyItems.map((_, index) => `/百脉淬身 转化 ${40 + index} 1`),
      '/百脉淬身 药力 2',
      '/我的炼体',
      ...bottomCommands
    ]);
    const nextSupply = await send('/百脉淬身 药力 2');
    assert.deepEqual(nextSupply.bold, supply.bold);
    assert.match(nextSupply.text, /第2\/3页 · 共15条/);
    assert.ok(nextSupply.commands.includes('/百脉淬身 转化 45 1'));
    assert.ok(nextSupply.commands.includes('/百脉淬身 药力 1'));
    assert.ok(nextSupply.commands.includes('/百脉淬身 药力 3'));
    const beforeGift = requests.length;
    await send('/百脉淬身 领药');
    assert.equal(requests.length, beforeGift);
    const converted = await send('/百脉淬身 转化 90 3');
    assert.match(converted.text, /> 已消耗 凝灵草 ×3\n> 获得药力：6\n> 药力 0 → 6/);
    assert.deepEqual(requests.at(-1)?.body.arguments, { selectedConversion: { itemId: 90, quantity: 3 } });
    liveView = {
      ...fixture,
      stageId: 13,
      realmName: '鸣髓',
      stageName: '洗髓',
      limit: 277,
      power: '600',
      tiers: [{ multiplier: 1, cost: '252', base: '252', allowed: true }],
      startRefs: { 1: ref }
    };
    const quote = await send('/百脉淬身 开始 13 1');
    assert.match(quote.text, /600 → 348/);
    assert.match(quote.text, /本轮扣药力 252 · 基础进度 252/);
    assert.deepEqual(requests.at(-1)?.body.arguments, { action: 'start', stageId: 13, multiplier: 1 });
    assert.ok(quote.commands.includes('/百脉淬身 确认 ' + ref));
    const result = await send('/百脉淬身 确认 ' + ref);
    assert.match(result.text, /开始淬炼\n+> 淬炼已显兆，选择应对后立即收功。\n> 本轮扣药力 252 · 基础进度 252\n> 药力 600 → 348/);
    assert.match(result.text, /玉蚕蜕衣 · 玉蚕蜕下的薄衣上有一串细孔/);
    assert.match(result.text, /‹依孔封穴 · 有几率省关材›‹抽丝导药›/);
    assert.doesNotMatch(result.text, /20%|返还药力/);
    assert.deepEqual(result.commands, ['/百脉淬身 应兆 92 左', '/百脉淬身 应兆 92 右', '/我的炼体', ...bottomCommands]);
    assert.doesNotMatch(result.text, /分钟|半途/);
    assert.deepEqual(requests.at(-1)?.body.arguments, { confirmationRef: ref });
    const resumed = await send('/百脉淬身 开始');
    assert.deepEqual(resumed, await send('/百脉淬身 身况'));
    assert.doesNotMatch(resumed.text, /\d:\d\d|半途/);
    assert.deepEqual(resumed.commands, result.commands);
    const instantResult = await send('/百脉淬身 应兆 92 左');
    assert.match(instantResult.text, /淬炼结果/);
    assert.match(instantResult.text, /实得进度 252/);
    assert.match(instantResult.text, /返还药力 0 · 药力余额 348 → 348/);
    assert.match(instantResult.text, /获得奇遇增益：本阶突破材料减免 20%/);
    assert.doesNotMatch(instantResult.text, /已记录本次应兆操作/);
    assert.deepEqual(instantResult.commands, ['/我的炼体', ...bottomCommands]);
    for (const command of ['/我的炼体', '/百脉淬身 身况', '/百脉淬身 开始']) {
      const used = await send(command);

      assert.match(used.text, /状态：今日已淬炼，明日可继续。/);
      assert.ok(used.commands.every(command => !/^\/百脉淬身 (?:开始|确认)/.test(command)));
    }
    const afterUse = liveView;
    liveView = { ...liveView, full: true, progress: '277', materials: [
      { itemId: 41, name: '凝灵丹', required: 8, available: 8 },
      { itemId: 43, name: '明悟丹', required: 8, available: 8 }
    ], canBreak: true, advanceRef: breakthroughRef };
    const discountedGate = await send('/我的炼体');
    assert.match(discountedGate.text, /突破：需要凝灵丹\(8\/8\)、明悟丹\(8\/8\)/);
    assert.match(discountedGate.text, /奇遇增益：本阶突破材料减免 20%/);
    assert.ok(discountedGate.commands.includes('/百脉淬身 确认 ' + breakthroughRef));
    liveView = afterUse;
    const stale = await send('/百脉淬身 确认 ' + staleStartRef);
    assert.match(stale.text, /状态：今日已开始一次淬炼，北京时间次日零点可再次开始。/);
    assert.deepEqual(stale.commands, ['/我的炼体', ...bottomCommands]);
    liveView = { ...liveView, nextStartAt: undefined };
    assert.ok((await send('/百脉淬身 开始')).commands.includes('/百脉淬身 确认 ' + ref));
    const breakthrough = await send('/百脉淬身 确认 ' + breakthroughRef);
    assert.match(breakthrough.text, /突破成功\n+消耗 聚灵草 ×2\n+> 突破至引脉 · 通经。\n> 基础生命 621 → 1,104/);
    assert.doesNotMatch(breakthrough.text, /剩余留存|≈/);
    assert.deepEqual(breakthrough.bold, ['突破成功', '基础生命 621 → 1,104', '基础物防 42 → 76', '基础法防 42 → 76', '抗暴率 0.81% → 1.44%']);
    assert.deepEqual(breakthrough.commands, ['/我的炼体', ...bottomCommands]);
    const promoted = await send('/百脉淬身 确认 ' + promotionRef);
    assert.match(promoted.text, /晋级成功\n+消耗 时间法则碎片 ×10、空间法则碎片 ×10/);
    assert.match(promoted.text, /已使用奇遇增益：本大境晋级成功率 \+10 个百分点/);
    assert.doesNotMatch(promoted.text, /留存|结余/);
    assert.deepEqual(promoted.bold, ['晋级成功', ...breakthrough.bold.slice(1)]);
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
  assert.equal(displayAmount(22.5), '23');
  assert.equal(displayAmount('1/3000000000000000000000000000000000'), '0');
  assert.equal(displayProgress('29', '17', 29), '46/29');
  assert.equal(displayProgress('1/2', '1/2', 15), '1/15');
  assert.equal(displayStat('antiCritRate', '180/11'), '16.36%');
  assert.equal(displayStat('antiCritRate', '3/400'), '<0.01%');
  assert.equal(displayStat('antiCritRate', '0'), '0%');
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
  assert.ok(!trainingScreen(full, '身况', 1).footer?.some(action => action.command === '/百脉淬身 开始'));
  assert.ok(JSON.stringify(trainingScreen(full, '关材', 1)).includes('突破 1'));
  assert.ok(!JSON.stringify(trainingScreen({ ...fixture, unlocked: false }, '药力', 1)).includes('转化'));
});

test('跨关应兆按实际结算点数展示，新旧历史各按其原始单位', async t => {
  const baseOutcome = { baseProgress: '15', bonusProgress: '0', gain: '15', applied: '1', overflow: '14', refund: '3/2' };
  const current = {
    ...fixture,
    limit: 23,
    capacity: 23,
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
    waiting: { ...current, session: { ...current.session, omenName: undefined, choices: undefined } },
    chosen: { ...current, session: { ...current.session, choice: 0 } },
    settled: {
      ...fixture,
      stageAction: '沿前几炉摸出的路径，把一道间断的脉息接上。',
      full: true,
      progress: '15',
      overflow: '3/2',
      lastSettlement: newest,
      lastReceipt: newest
    },
    later: { ...fixture, lastSettlement: newest, lastReceipt: { action: 'convert' } },
    legacy: { ...fixture, lastReceipt: oldest }
  };
  let state: keyof typeof views = 'ongoing';
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, r.path.endsWith('history') ? history : views[state]));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  async function send(text: string) {
    const res = await app.dispatch(app.events.groupMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(res.errors, []);
    assert.equal(res.messages.length, 1);
    return inspectMessage(res.messages[0].nodes);
  }
  const screen = await send('/百脉淬身 身况');
  assert.match(screen.text, /百脉淬身\n+> 引脉 · 感脉\n> 本阶进度 22\/23\n> 药力余额 30\n> 淬炼中 · .* 收功/);
  assert.match(screen.text, /药力行至半途，体内出现「指节轻叩」的异象。/);
  assert.match(screen.text, /‹收锤留药›\s*‹重叩第三声›/);
  assert.doesNotMatch(screen.text, /基础生命|已扣药力|异象额外进度|返药力|40%|炉/u);
  assert.deepEqual(screen.commands, ['/百脉淬身 应兆 7 左', '/百脉淬身 应兆 7 右', '/我的炼体', ...bottomCommands]);
  state = 'chosen';
  const chosen = await send('/百脉淬身 身况');
  assert.match(chosen.text, /药力行至半途，体内出现「指节轻叩」的异象。\n> 已选择：收锤留药/);
  assert.deepEqual(chosen.commands, ['/我的炼体', ...bottomCommands]);
  const chosenHome = await send('/我的炼体');
  assert.match(chosenHome.text, /‹查看身况›/);
  assert.doesNotMatch(chosenHome.text, /有可选择的显兆选项/);
  state = 'waiting';
  const waiting = await send('/百脉淬身 身况');
  assert.match(waiting.text, /淬炼中 · .* 收功/);
  assert.doesNotMatch(waiting.text, /异象|已选择/);
  const waitingHome = await send('/我的炼体');
  assert.match(waitingHome.text, /‹查看身况›/);
  assert.doesNotMatch(waitingHome.text, /有可选择的显兆选项/);
  state = 'settled';
  const settled = await send('/百脉淬身 身况');
  assert.match(settled.text, /本阶进度 17\/15\n> 药力余额 30\n> 本阶圆满。/);
  assert.doesNotMatch(settled.text, /炉|留存|结余|收功回执|实得进度/u);
  assert.deepEqual(settled.commands, ['/我的炼体', ...bottomCommands]);
  state = 'ongoing';
  const active = await send('/我的炼体');
  assert.match(active.text, /淬炼中 · .* 收功\n> 有可选择的显兆选项/);
  assert.match(active.text, /‹查看身况›/);
  assert.ok(active.commands.includes('/百脉淬身 身况'));
  assert.doesNotMatch(active.text, /最近收功/);
  for (const step of ['settled', 'later', 'legacy'] as const) {
    state = step;
    const home = await send('/我的炼体');
    assert.doesNotMatch(home.text, /最近收功|实得进度|本阶生效|本轮留存|旧版单位记录/);
    if (step === 'settled') assert.match(home.text, /本阶进度：17\/15/);
  }
  const push = app.run(() => inspectMessage(trainingOmenNotice(current.session) ?? []));
  assert.match(push.text, /半途显兆/);
  assert.doesNotMatch(push.text, /已入账属性|异象额外进度|返药力|40%|炉/u);
  assert.ok(push.commands.includes('/百脉淬身 应兆 7 左'));
  assert.ok(push.commands.includes('/百脉淬身 应兆 7 右'));
  const book = await send('/百脉淬身 账本');
  assert.match(book.text, /440 旧版进度/);
  const bill = await send('/百脉淬身 账单 3 1 2');
  assert.match(bill.text, /基础进度 15 · 异象额外进度 2/);
  assert.match(bill.text, /实得进度 17\n/);
  assert.doesNotMatch(bill.text, /留存|结余|\d+\.\d+/u);
  const old = await send('/百脉淬身 账单 3 1 1');
  assert.match(old.text, /此笔进度按当时的旧版单位记录/);
  assert.doesNotMatch(old.text, /异象额外进度/);
});
