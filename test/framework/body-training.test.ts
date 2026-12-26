import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { createTestApp, inspectMessage } from 'alemonjs/testing';
import { businessEnvelope, gameFixture } from './fixture';
import { createGameRouter } from '../../src/router';
import { parseTrainingCommand } from '../../src/response/bodyTraining/commands';
import { bubbleIssues } from '../../src/response/presentation';
import { trainingScreen } from '../../src/response/bodyTraining/view';
import type { TrainingReceipt, TrainingView } from '../../src/response/bodyTraining/model';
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
  stageName: '前期',
  stageDetailName: '感脉',
  realmName: '引脉',
  stageAction: '静心感脉',
  revision: 1,
  power: '30',
  progress: '0',
  limit: 15,
  overflow: '0',
  capacity: 15,
  attributes: { hp: '0', physicalDefense: '0', magicDefense: '0' },
  terminal: false,
  full: false,
  canBreak: false,
  tiers: [
    { multiplier: 1, cost: '30', base: '30', allowed: true },
    { multiplier: 2, cost: '60', base: '45', allowed: true }
  ],
  ingredients: [{ itemId: 40, name: '聚灵草', power: '1', available: 4, reserved: 1 }],
  materials: []
};
const ref = 'r1_1_bt_abc_' + 'a'.repeat(24);
const breakthroughRef = ref.replace('_abc_', '_minor_');
const promotionRef = ref.replace('_abc_', '_major_');
const failedPromotionRef = ref.replace('_abc_', '_failed_');
const staleStartRef = ref.replace('_abc_', '_stale_');
const nextStartAt = '2026-12-05T00:00:00+08:00';
const bottomCommands = ['/我', '/属性面板', '/查看主线', '/我的活动', '/商店'];

const settledRound: TrainingReceipt = {
  action: 'settle',
  message: '淬炼结束，进度已入账。',
  stageId: 13,
  sessionId: 92,
  progressUnit: 'standard-power',
  baseProgress: '252',
  gain: '252',
  applied: '252',
  overflow: '0',
  cost: '0',
  refund: '0',
  before: '348',
  after: '348',
  statsBefore: { hp: '5290', physicalDefense: '331', magicDefense: '331' },
  statsAfter: { hp: '5330', physicalDefense: '333', magicDefense: '333' }
};
const trainResult: TrainingReceipt = {
  ...settledRound,
  action: 'start',
  cost: '252',
  before: '600',
  settlement: settledRound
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
            message: '确认后立即扣除药力并结算淬炼进度。',
            before: '600',
            after: '348',
            cost: '252',
            gain: '252',
            applied: '252',
            overflow: '0'
          };
        if (r.path.endsWith('preview') && args && typeof args === 'object' && 'action' in args && args.action === 'breakthrough') {
          data = {
            ...data as object,
            confirmationRef: promotionRef,
            fromStageLabel: '韧筋 · 后期',
            toStageLabel: '钟骨 · 前期',
            promotionSuccessRate: 100,
            items: [{ name: '化灵露', quantity: 5 }]
          };
        }
        if (r.path.endsWith('action')) {
          if (args && typeof args === 'object' && 'selectedConversion' in args) {
            data = { action: 'convert', message: '原物转化为个人药力。', gain: '6', before: '0', after: '6', items: [{ name: '凝灵草', quantity: 3 }] };
          } else if (args && typeof args === 'object' && 'confirmationRef' in args && args.confirmationRef === failedPromotionRef) {
            data = {
              action: 'breakthrough', message: '已消耗 化灵露 ×5', progressUnit: 'standard-power',
              majorPromotion: true, promotionFailed: true, progressLost: '6', nextPromotionSuccessRate: 100,
              items: [{ name: '化灵露', quantity: 5 }],
              statsBefore: { hp: '14283/5', physicalDefense: '993/25', magicDefense: '993/25' },
              statsAfter: { hp: '15867279/5600', physicalDefense: '220749/5600', magicDefense: '220749/5600' }
            };
          } else if (args && typeof args === 'object' && 'confirmationRef' in args &&
            (args.confirmationRef === breakthroughRef || args.confirmationRef === promotionRef)) {
            const major = args.confirmationRef === promotionRef;

            data = {
              action: 'breakthrough',
              majorPromotion: major,
              message: major ? '晋级至周天无漏 · 前期。' : '突破至引脉 · 后期。',
              progressUnit: 'standard-power',
              applied: '20',
              overflow: major ? '7' : '0',
              statsBefore: { hp: '621', physicalDefense: '42', magicDefense: '42' },
              statsAfter: { hp: '1104', physicalDefense: '76', magicDefense: '76' },
              items: major
                ? [{ name: '时间法则碎片', quantity: 10 }, { name: '空间法则碎片', quantity: 10 }]
                : []
            };
          } else {
            data = trainResult;
            liveView = { ...liveView, progress: '252', power: '348', nextStartAt, lastReceipt: trainResult, lastSettlement: settledRound };
          }
        }
        if (r.path.endsWith('history'))
          data = {
            entries: [{ id: 11, at: '2026-12-02T10:00:00Z', receipt: { action: 'start', message: '淬炼记录。', cost: '15', before: '30', after: '15' } }],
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
    liveView = { ...fixture, power: '0', attributes: { hp: '397', physicalDefense: '27', magicDefense: '27' } };
    const training = await send('/我的炼体');
    assert.match(training.text, /百脉淬身\n\n> 当前体魄：引脉 · 前期\n> 本阶进度：0\/15/);
    assert.doesNotMatch(training.text, /感脉/);
    assert.match(training.text, /> 当前属性：\n> 基础生命 397\n> 基础物防 27\n> 基础法防 27/);
    assert.doesNotMatch(training.text, /抗暴/);
    assert.deepEqual(training.bold, ['百脉淬身', '基础生命 397', '基础物防 27', '基础法防 27']);
    assert.match(training.text, /\n药力余额 0 ‹备药力›\n+> 本轮至少需 30 药力/);
    assert.deepEqual(await send('/炼体'), training);
    assert.deepEqual(await send('/百脉淬身'), training);
    assert.deepEqual(training.commands, ['/百脉淬身 药力', '/百脉淬身 开始', '/百脉淬身 身况', ...bottomCommands]);
    liveView = { ...liveView, full: true, progress: '15', overflow: '2', nextRealmName: '引脉', canBreak: true, advanceRef: breakthroughRef, nextStartAt };
    const minor = await send('/我的炼体');
    assert.match(minor.text, /本阶进度：17\/15/);
    assert.match(minor.text, /突破：进度已满，可直接突破。/);
    assert.doesNotMatch(minor.text, /本轮至少需|当前成功率/);
    assert.deepEqual(minor.commands, ['/百脉淬身 药力', '/炼体 突破', '/百脉淬身 身况', ...bottomCommands]);
    const minorAdvance = await send('/炼体 突破');
    assert.match(minorAdvance.text, /突破成功/);
    assert.deepEqual(requests.at(-2)?.body.arguments, { prepare: 'advance' });
    assert.deepEqual(requests.at(-1)?.body.arguments, { confirmationRef: breakthroughRef });
    const major = {
      ...liveView,
      stageId: 7,
      realmName: '韧筋',
      stageName: '后期',
      stageDetailName: '合劲',
      progress: '64',
      limit: 64,
      nextRealmName: '钟骨',
      advanceRef: promotionRef,
      promotionSuccessRate: 100,
      materials: [{ itemId: 42, name: '化灵露', required: 5, available: 5 }]
    };
    liveView = major;
    const promotion = await send('/我的炼体');
    assert.match(promotion.text, /晋级：需要化灵露\(5\/5\)/);
    assert.doesNotMatch(promotion.text, /成功率/);
    const promotionQuote = await send('/百脉淬身 突破 7');
    assert.match(promotionQuote.text, /百脉淬身 · 核对\n+> 韧筋 · 后期 → 钟骨 · 前期\n> 消耗 化灵露 ×5/);
    assert.deepEqual(promotionQuote.commands, ['/我的炼体', '/百脉淬身 身况', ...bottomCommands]);
    assert.match(promotion.text, /‹晋级›/);
    assert.deepEqual(promotion.commands, ['/百脉淬身 药力', '/炼体 晋级', '/百脉淬身 身况', ...bottomCommands]);
    const promotionMaterials = await send('/百脉淬身 关材');
    assert.doesNotMatch(promotionMaterials.text, /成功率/);
    assert.ok(promotionMaterials.commands.includes('/炼体 晋级'));
    const beforeWrongVerb = requests.length;
    assert.match((await send('/炼体 突破')).text, /晋级：需要化灵露/);
    assert.deepEqual(requests.slice(beforeWrongVerb).map(request => request.body.arguments), [{ prepare: 'advance' }]);
    const beforePromotion = requests.length;
    const majorAdvance = await send('/炼体 晋级');
    assert.match(majorAdvance.text, /炼体 · 晋级确认\n+> 韧筋 · 后期 → 钟骨 · 前期\n> 消耗 化灵露 ×5/);
    assert.doesNotMatch(majorAdvance.text, /成功率/);
    const confirmPromotion = '/百脉淬身 确认 ' + promotionRef;
    assert.deepEqual(majorAdvance.commands, [confirmPromotion, '/百脉淬身 身况', ...bottomCommands]);
    assert.ok([...confirmPromotion].length <= 80);
    assert.deepEqual(requests.slice(beforePromotion).map(request => request.body.arguments), [{}, { action: 'breakthrough', stageId: 7 }]);
    assert.match((await send(confirmPromotion)).text, /晋级成功/);
    assert.deepEqual(requests.at(-1)?.body.arguments, { confirmationRef: promotionRef });
    liveView = { ...major, canBreak: false, realmReached: false, requiredCultivation: '金丹' };
    const gated = await send('/我的炼体');
    assert.match(gated.text, /修为要求：金丹/);
    assert.deepEqual(gated.commands, ['/百脉淬身 药力', '/百脉淬身 身况', ...bottomCommands]);
    liveView = {
      ...major,
      canBreak: false,
      materials: major.materials.map(material => ({ ...material, available: 0 }))
    };
    const missing = await send('/我的炼体');
    assert.match(missing.text, /晋级：需要化灵露\(0\/5\)/);
    assert.deepEqual(missing.commands, ['/百脉淬身 药力', '/百脉淬身 身况', ...bottomCommands]);
    const beforeMissing = requests.length;
    assert.match((await send('/炼体 晋级')).text, /晋级：需要化灵露\(0\/5\)/);
    assert.deepEqual(requests.slice(beforeMissing).map(request => request.body.arguments), [{}]);
    liveView = { ...fixture, startRefs: { 1: ref } };
    const overview = await send('/百脉淬身 身况');
    assert.deepEqual(await send('/百脉淬身 炉况'), overview);
    assert.ok(overview.commands.includes('/百脉淬身 开始'));
    assert.match(overview.text, /引脉 · 前期\n> 淬身阶段：感脉/);
    const tiers = await send('/百脉淬身 开始');
    assert.deepEqual(await send('/百脉淬身 开炉档位'), tiers);
    assert.ok(tiers.commands.includes('/百脉淬身 确认 ' + ref));
    assert.match(tiers.text, /选择淬炼消耗\n+确认档位后立即结算。每日北京时间零点刷新次数。\n+> 正常 · 耗药力 30 · 进度 30 ‹确认淬炼›/);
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
      stageName: '中期',
      stageDetailName: '引息',
      limit: 21,
      power: '640',
      tiers: displayTiers.map(([, multiplier, cost, base]) => ({ multiplier, cost: String(cost), base: String(base), allowed: true })),
      startRefs
    };
    const openTiers = await send('/百脉淬身 开始');
    for (const [label, , cost, base] of displayTiers) {
      assert.ok(openTiers.text.includes(`> ${label} · 耗药力 ${cost} · 进度 ${base} ‹确认淬炼›`));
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
      stageName: '中期',
      stageDetailName: '洗髓',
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
    assert.match(result.text, /淬炼结果\n+> 消耗药力 252\n> 药力余额 600 → 348\n> 实得进度 252/);
    assert.doesNotMatch(result.text, /应兆|显兆|奇遇|返还药力|抗暴/);
    assert.deepEqual(result.commands, ['/我的炼体', ...bottomCommands]);
    assert.deepEqual(requests.at(-1)?.body.arguments, { confirmationRef: ref });
    const latest = await send('/百脉淬身 回执');
    assert.match(latest.text, /实得进度 252/);
    assert.doesNotMatch(latest.text, /最近收功/);
    const beforeOldCommands = requests.length;
    for (const old of ['应兆 92 左', '预设', '定招 左右左右左右', '淬身谱', '补读 1 1 0']) {
      assert.match((await send('/百脉淬身 ' + old)).text, /请从身况选择操作/);
    }
    assert.equal(requests.length, beforeOldCommands);
    for (const command of ['/我的炼体', '/百脉淬身 身况', '/百脉淬身 开始']) {
      const used = await send(command);

      assert.match(used.text, /状态：今日已淬炼，明日可继续。/);
      assert.ok(used.commands.every(command => !/^\/百脉淬身 (?:开始|确认)/.test(command)));
    }
    const afterUse = liveView;
    liveView = { ...liveView, full: true, progress: '277', hint: '本阶已圆满，可直接突破。', nextRealmName: '鸣髓', nextStageName: '后期', canBreak: true, advanceRef: breakthroughRef };
    const freeGate = await send('/百脉淬身 关材');
    assert.match(freeGate.text, /本阶已圆满，可直接突破。/);
    assert.doesNotMatch(freeGate.text, /持有|需要|扣除|材料/);
    assert.ok(freeGate.commands.includes('/炼体 突破'));
    liveView = afterUse;
    const stale = await send('/百脉淬身 确认 ' + staleStartRef);
    assert.match(stale.text, /状态：今日已开始一次淬炼，北京时间次日零点可再次开始。/);
    assert.deepEqual(stale.commands, ['/我的炼体', ...bottomCommands]);
    liveView = { ...liveView, nextStartAt: undefined };
    assert.ok((await send('/百脉淬身 开始')).commands.includes('/百脉淬身 确认 ' + ref));
    const breakthrough = await send('/百脉淬身 确认 ' + breakthroughRef);
    assert.match(breakthrough.text, /突破成功\n+> 突破至引脉 · 后期。\n> 基础生命 621 → 1,104/);
    assert.doesNotMatch(breakthrough.text, /消耗|剩余留存|≈/);
    assert.deepEqual(breakthrough.bold, ['突破成功', '基础生命 621 → 1,104', '基础物防 42 → 76', '基础法防 42 → 76']);
    assert.deepEqual(breakthrough.commands, ['/我的炼体', ...bottomCommands]);
    const promoted = await send('/百脉淬身 确认 ' + promotionRef);
    assert.match(promoted.text, /晋级成功\n+消耗 时间法则碎片 ×10、空间法则碎片 ×10/);
    assert.doesNotMatch(promoted.text, /留存|结余/);
    assert.deepEqual(promoted.bold, ['晋级成功', ...breakthrough.bold.slice(1)]);
    const failure = await send('/百脉淬身 确认 ' + failedPromotionRef);
    assert.match(failure.text, /晋级失败\n+> 已消耗 化灵露 ×5\n> 损失进度：6\n> 下次成功率：100%\n> 基础生命 2,856 → 2,833\n> 基础物防 39 → 39\n> 基础法防 39 → 39/);
    assert.doesNotMatch(failure.text, /抗暴/);
    assert.equal(failure.text.match(/化灵露 ×5/gu)?.length, 1);
    assert.deepEqual(failure.commands, ['/我的炼体', ...bottomCommands]);
    const count = requests.length;
    await send('/百脉淬身 确认 ' + ref + ' 2');
    assert.equal(requests.length, count);
    const book = await send('/百脉淬身 账本');
    assert.ok(book.commands.includes('/百脉淬身 账单 12 1 11'));
    assert.ok(book.commands.includes('/百脉淬身 账本 11'));
    const bill = await send('/百脉淬身 账单 12 1 11');
    assert.match(bill.text, /淬炼记录/);
    assert.deepEqual(requests.at(-1)?.body.arguments, { before: 12 });
  });
test('每个状态卡限制、转化校验与圆满关口', async t => {
  const app = createTestApp({ config: { 'qq-bot': { app_id: '100017' } } });
  t.after(() => app.dispose());
  assert.equal(displayAmount(22.5), '23');
  assert.equal(displayAmount('1/3000000000000000000000000000000000'), '0');
  assert.equal(displayProgress('29', '17', 29), '46/29');
  assert.equal(displayProgress('1/2', '1/2', 15), '1/15');
  assert.equal(displayStat('60001/2'), '30,000');
  for (const pane of ['身况', '开始', '药力', '关材', '回执'] as const) {
    assert.deepEqual(
      app.run(() => bubbleIssues(trainingScreen(fixture, pane, 1))),
      []
    );
  }
  assert.equal(parseTrainingCommand('/百脉淬身 转化 40 2 40 1').kind, 'invalid');
  assert.deepEqual(parseTrainingCommand('炼体 突破'), { kind: 'advance', verb: '突破' });
  assert.deepEqual(parseTrainingCommand('炼体 晋级'), { kind: 'advance', verb: '晋级' });
  assert.deepEqual(parseTrainingCommand('/百脉淬身 留药 40 0'), { kind: 'preview', input: { action: 'reserve', items: [{ itemId: 40, quantity: 0 }] } });
  const full = { ...fixture, full: true, progress: '15', overflow: '3/2', canBreak: true, advanceRef: ref };
  assert.ok(!trainingScreen(full, '身况', 1).footer?.some(action => action.command === '/百脉淬身 开始'));
  assert.ok(JSON.stringify(trainingScreen(full, '关材', 1)).includes('/炼体 突破'));
  assert.ok(!JSON.stringify(trainingScreen({ ...fixture, unlocked: false }, '药力', 1)).includes('转化'));
});

test('历史账单保留实际进度和退款，隐藏已下架的剧情与抗暴', async t => {
  const entries = [
    { id: 2, at: '2026-12-02T12:00:00Z', receipt: {
      action: 'settle', message: '旧轮显兆剧情', stageId: 1, sessionId: 8, progressUnit: 'standard-power',
      baseProgress: '15', bonusProgress: '2', gain: '17', applied: '15', overflow: '2', refund: '2', before: '1', after: '3',
      statsBefore: { hp: '0', physicalDefense: '0', magicDefense: '0', antiCritRate: '0' },
      statsAfter: { hp: '1566/7', physicalDefense: '108/7', magicDefense: '108/7', antiCritRate: '45/154' }
    } },
    { id: 1, at: '2026-12-01T12:00:00Z', receipt: {
      action: 'settle', message: '前一轮应兆剧情', stageId: 1, sessionId: 7,
      gain: '440', applied: '400', overflow: '40', refund: '0', before: '1', after: '1'
    } }
  ];
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, { entries }));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  async function send(text: string) {
    const res = await app.dispatch(app.events.groupMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(res.errors, []);
    assert.equal(res.messages.length, 1);
    return inspectMessage(res.messages[0].nodes).text;
  }
  assert.match(await send('/百脉淬身 账本'), /440 旧版进度/);
  const bill = await send('/百脉淬身 账单 3 1 2');
  assert.match(bill, /实得进度 17\n> 返还药力 2 · 药力余额 1 → 3/);
  assert.match(bill, /基础生命 0 → 223/);
  assert.doesNotMatch(bill, /显兆|应兆|奇遇|额外进度|抗暴/);
  const old = await send('/百脉淬身 账单 3 1 1');
  assert.match(old, /此笔进度按当时的旧版单位记录/);
  assert.doesNotMatch(old, /应兆|额外进度|返还药力/);
});
