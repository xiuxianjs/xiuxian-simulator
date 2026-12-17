import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { presentationCommandFilter, startFeatureVisibility } from '../../src/utils/featureVisibility';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });

const token = (kind: string) => 'r1_fr_' + kind + '_mrzzzzzz_' + 'a'.repeat(24);
for (const privateChat of [false, true]) {
  test('启用气泡过滤后指定生活天赋保留确认、重新选择与返回，私聊=' + privateChat, async t => {
    const features = { profile: true, 'spirit-root': false };
    const { app } = await gameFixture(t, req => {
      if (req.path.endsWith('/content/tianshu')) return {
        gateVersion: 1, intro: '', realmUnlocks: [], notes: [],
        commandFeatures: { 天赋: 'profile', 灵根: 'spirit-root' },
        featureCatalog: [{ stageLevel: 0, stageName: '', features: Object.entries(features).map(([id, realmReached]) => ({
          id, name: id, realm: '', description: '', realmReached, visible: realmReached, conditions: []
        })) }]
      };
      if (req.path.endsWith('?view=access')) return { gateVersion: 1, features };
      return businessEnvelope(req.bid, { title: '指定生活天赋', heading: '', text: '消耗：逆命水 10瓶 · 可用 10瓶', advice: [], buttons: [
        { label: '确认消耗10瓶', command: '/改命 确认 ' + token('ft') },
        { label: '重新选择', command: '/改命 指定 生活' },
        { label: '返回天赋', command: '/天赋' }
      ] });
    });
    await app.mount({ responseRouter: router });
    await app.invoke(app.events.groupMessage(), startFeatureVisibility);
    const input = { text: '/改命 指定 生活 S24', platform: 'qq-bot' };
    const event = privateChat ? app.events.privateMessage(input) : app.events.groupMessage(input);
    const result = await app.dispatch(event);
    assert.deepEqual(result.errors, []);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    const commands = inspectMessage(result.messages[0].nodes).commands.filter(cmd => /^\/(改命|天赋)/.test(cmd));
    assert.deepEqual(commands, ['/改命 确认 ' + token('ft'), '/改命 指定 生活', '/天赋']);
    const filter = await app.run(() => presentationCommandFilter());
    const allow = (cmd: string) => app.run(() => filter(cmd));
    for (const cmd of ['指定 生活 S24', '战斗', '概率 修行', '继续 天赋', '接受 ' + token('ft'), '保留 ' + token('ft')]) assert.ok(allow('/改命 ' + cmd), cmd);
    for (const cmd of ['灵根 背包', '继续 灵根', '确认 ' + token('fr'), '确认 无效', '未知']) assert.ok(!allow('/改命 ' + cmd), cmd);
  });
}
