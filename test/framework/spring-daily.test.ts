import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { writeFileSync } from 'node:fs';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

const routine = '/一键日常';
const empty = { state: 'empty' };
test('新春日常只显示新增回执，待核对时保留已到账项目', async t => {
  const spring: { lines: string[]; pending?: string[] } = {
    lines: ['吉签 · 五谷丰登　闭关基础修为 +10%（今日出关有效）', '开街礼 · 年货礼 · 收竿礼 已到账', '灵晶×1888、藏宝图×10、洗涤石×10、精力丹×5、元力丹×5、灵石×50000、定鳞饵×37']
  };
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, {
    spring,
    plots: {state:'settled',receipt:{message:'浇灌：2 项\n收割：1 项'}},
    activity: { state: 'settled', receipt: {daily:empty,weekly:empty} },
    guild: { state: 'settled', receipt: {daily:empty,weekly:empty} },
    newcomer: empty,
    checkin: { state: 'settled', receipt: { results: [{ name: '日常签到', status: 'done', message: '签到成功' }] } },
    remaining: { state: 'settled', receipt: { errands: true, requestedTab: '', view: { defaultTabKey: 'activity', tabs: ['checkin', 'activity', 'cultivation', 'dungeon', 'guild', 'master', 'companion', 'event', 'auto'].map(tabKey => ({ tabKey, tabName: tabKey, visible: true, hasActionable: false, items: [] })) } } }
  }));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const capture = async () => {
    const result = await app.dispatch(app.events.privateMessage({ text: routine, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    return inspectMessage(result.messages[0].nodes);
  };
  const first = await capture();
  assert.match(first.text, /五谷丰登[\s\S]+藏宝图×10/);
  assert.ok(first.commands.includes('/新春'));
  spring.lines = [];
  const second = await capture();
  assert.doesNotMatch(second.text, /新春福利|藏宝图/);
  spring.lines = ['灯火礼 已到账', '灵晶×88'];
  spring.pending = ['年货礼'];
  const failed = await capture();
  assert.match(failed.text, /年货礼待核对[\s\S]+灵晶×88/);
  assert.ok(failed.commands.includes('/新春 福利'));
  if (process.env.XX_DAILY_VIEW) writeFileSync(process.env.XX_DAILY_VIEW, JSON.stringify([first, second, failed]));
});
