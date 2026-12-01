import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import ranking from '../../src/response/killGodList/res';
import claim from '../../src/response/killGodList/claimTitle/res';
import { parseBackendKillGodRanking } from '../../src/api/bot/shaqi-queries';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });

const shaQiInfo = { shaQi: 998, onKillGodList: true, killGodThreshold: 30, dailyDecayAmount: 1, jinpenReduceAmount: 2 };
const list = [
  { rank: 1, uid: 1000005, name: '柳如烟', shaQi: 999 },
  { rank: 2, uid: 1002220, name: '梦碎龙呤', shaQi: 999 },
  { rank: 3, uid: 1000118, name: '王', shaQi: 999 },
  { rank: 4, uid: 1000049, name: '雪', shaQi: 998 }
];
const rankingData = (overrides: Record<string, unknown>) => ({
  list,
  shaQiInfo,
  robberyRemaining: 3,
  robberyDailyMax: 5,
  streak: 0,
  streakBonusPercent: 0,
  streakText: '',
  killGodThreshold: 30,
  rankingRuleText: '',
  hasKillGodTitle: false,
  canClaimTitle: false,
  myRank: 4,
  ...overrides
});

const states = [
  {
    name: '榜一可领',
    data: rankingData({ myRank: 1, canClaimTitle: true }),
    lines: ['状态：你当前是杀神榜榜一 · 可领取「杀神」称号'],
    buttons: ['/领取杀神称号'],
    absent: [] as string[]
  },
  {
    name: '非榜一不可领',
    data: rankingData({}),
    lines: ['状态：当前第 4 名 · 煞气 998 · 仅榜一可领'],
    buttons: [] as string[],
    absent: ['/领取杀神称号', '「杀神」称号可领取']
  },
  {
    name: '已持有未佩戴',
    data: rankingData({ hasKillGodTitle: true }),
    lines: ['状态：你已持有「杀神」称号 · 可在 /我的称号 佩戴'],
    buttons: ['/我的称号'],
    absent: ['/领取杀神称号', '仅榜一可领']
  },
  {
    name: '未上榜',
    data: rankingData({ myRank: 0, shaQiInfo: { ...shaQiInfo, shaQi: 12, onKillGodList: false } }),
    lines: [] as string[],
    buttons: [] as string[],
    absent: ['/领取杀神称号', '状态：', '仅榜一可领', '第 0 名']
  }
];

for (const state of states) for (const isPrivate of [false, true]) {
  test(`杀神榜 ${state.name} private=${isPrivate} 渲染服务端状态`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, state.data));
    const event = isPrivate
      ? app.events.privateMessage({ text: '/杀神榜', platform: 'qq-bot' })
      : app.events.groupMessage({ text: '/杀神榜', platform: 'qq-bot' });
    const result = await app.runHandler(ranking, event);
    assert.equal(requests.length, 1);
    assert.ok(requests[0].path.endsWith('/pvp.kill-god-ranking'));
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    const view = inspectMessage(message.nodes);
    for (const line of state.lines) assert.ok(view.text.includes(line), `${line} missing in ${view.text}`);
    for (const command of state.buttons) assert.ok(view.commands.includes(command), `${command} missing in ${view.commands.join(',')}`);
    for (const absent of state.absent) assert.ok(!view.text.includes(absent) && !view.commands.includes(absent), `${absent} must stay absent`);
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  });
}

test('杀神榜缺省 myRank 时按未上榜处理且不显示名次', async () => {
  const withoutRank: Record<string, unknown> = rankingData({});
  delete withoutRank.myRank;
  const parsed = parseBackendKillGodRanking(withoutRank);
  assert.equal(parsed.myRank, 0);
  assert.equal(parseBackendKillGodRanking(rankingData({ myRank: 4 })).myRank, 4);
  for (const invalid of ['4', null, Infinity, {}]) assert.throws(() => parseBackendKillGodRanking(rankingData({ myRank: invalid })));
});

const precise = '仅杀神榜榜一可领取此称号。需要：第 1 名（煞气 999）· 现有：第 4 名（煞气 998）';
for (const isPrivate of [false, true]) {
  test(`领取失败原样展示服务端精确数字 feedback private=${isPrivate}`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, undefined, [
      { title: '称号', heading: '', text: precise, buttons: [], advice: [] }
    ]));
    const event = isPrivate
      ? app.events.privateMessage({ text: '/领取杀神称号', platform: 'qq-bot' })
      : app.events.groupMessage({ text: '/领取杀神称号', platform: 'qq-bot' });
    const result = await app.runHandler(claim, event);
    assert.equal(requests.length, 1);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    const view = inspectMessage(message.nodes);
    assert.ok(view.text.includes(precise), view.text);
    assert.ok(!view.text.includes('领取失败，请稍后再试'), view.text);
    for (const command of ['/杀神榜', '/我的称号']) assert.ok(view.commands.includes(command));
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  });
  test(`领取失败原样展示服务端精确数字 http private=${isPrivate}`, async t => {
    const { app, requests } = await gameFixture(t, () => ({ code: 'CONFLICT', message: precise }), 409);
    const event = isPrivate
      ? app.events.privateMessage({ text: '/领取杀神称号', platform: 'qq-bot' })
      : app.events.groupMessage({ text: '/领取杀神称号', platform: 'qq-bot' });
    const result = await app.runHandler(claim, event);
    assert.equal(requests.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(view.text.includes(precise), view.text);
    assert.ok(!view.text.includes('领取失败，请稍后再试'), view.text);
    assert.ok(view.commands.includes('/杀神榜'));
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  });
}
