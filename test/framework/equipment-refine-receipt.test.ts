import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import refine from '../../src/response/equipment/refine/res';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => {
  mock.timers.reset();
  await shutdownLogger();
});
const reference = 'r1_tv_er_mybipxf0_0123456789abcdef01234567';
const item = { id: 8322, name: '「绝品」星纹袍', slot: '衣服', quality: 99, progress: 0, limit: 1600, maxCount: 160 };
const receipt = {
  mode: 'batch',
  items: [item],
  odds: ['普通淬炼', '灵光乍现', '器韵共鸣', '天工造化'].map((name, i) => ({ name, chance: [75, 20, 4, 1][i], gain: [10, 20, 50, 100][i] })),
  material: 6,
  stone: 1092483,
  price: 1000,
  count: 50,
  affordable: 50,
  cost: 50000,
  before: [0, 0, 495, 495, 7425, 0],
  after: [0, 0, 495, 495, 7425, 0],
  rolls: [39, 9, 2, 0],
  gain: 670,
  result: { ...item, progress: 670, maxCount: 93 }
};
test('精炼确认和查询回执都显示已结算进度', async t => {
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, receipt));
  for (const verb of ['确认精炼装备', '查询精炼回执']) {
    const result = await app.runHandler(refine, app.events.privateMessage({ text: '/' + verb + ' ' + reference, platform: 'qq-bot' }));
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, /670\/1600/);
  }
  assert.equal(requests.length, 2);
});
for (const recovered of [true, false])
  test('确认响应异常只核对原回执，恢复=' + recovered, async t => {
    let calls = 0;
    const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, ++calls === 2 && recovered ? receipt : {}));
    const result = await app.runHandler(refine, app.events.privateMessage({ text: '/确认精炼装备 ' + reference, platform: 'qq-bot' }));
    const view = inspectMessage(result.messages[0].nodes);
    assert.deepEqual(
      requests.map(r => r.body.arguments),
      [
        { mode: 'confirm', reference },
        { mode: 'receipt', reference }
      ]
    );
    assert.notEqual(requests[0].idempotencyKey, requests[1].idempotencyKey);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    assert.match(view.text, recovered ? /670\/1600/ : /待核对.*请勿重复精炼/s);
  });
for (const valid of [true, false])
  test('手动核对缺少明细，费用校验通过=' + valid, async t => {
    const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, { ...receipt, rolls: undefined, cost: valid ? 50000 : 1000 }));
    const result = await app.runHandler(refine, app.events.privateMessage({ text: '/查询精炼回执 ' + reference, platform: 'qq-bot' }));
    const view = inspectMessage(result.messages[0].nodes);
    assert.deepEqual(
      requests.map(r => r.body.arguments),
      [{ mode: 'receipt', reference }]
    );
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    if (valid) assert.match(view.text, /已结算.*670\/1600.*精炼石 50 · 灵石 50,000/s);
    else {
      assert.match(view.text, /待核对/);
      assert.ok(view.commands.includes('/查询精炼回执 ' + reference));
      assert.ok(view.commands.includes('/精炼装备'));
    }
  });
