import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { after, before, mock, test } from 'node:test';
import { Format, ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { goTestFixture } from '../helpers/go-fixture.mjs';
import { businessEnvelope, gameFixture } from './fixture';
import tianshu from '../../src/response/tianshu/res';
import { mentionsRetiredFeature } from '../../src/response/retiredFeatures';


import { startFeatureVisibility } from '../../src/utils/featureVisibility';
import { useMessage } from '../../src/utils/useMessage';
import type { TianshuContent } from '../../src/api/bot/tianshu-content';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });
const output = goTestFixture(['test', './internal/service', '-run', '^TestTianshuPresentationCommandBoundaryFixture$', '-v', '-count=1'], {
  cwd: fileURLToPath(new URL('../../../xiuxian-game-server', import.meta.url)), encoding: 'utf8', maxBuffer: 32 * 1024 * 1024
});
const rows = [...output.matchAll(/TIANSHU_PRESENTATION_BOUNDARY=(.+)/g)].map(match => JSON.parse(match[1]) as { level: number; content: TianshuContent; allowed: string[] });
assert.deepEqual(rows.map(row => row.level), Array.from({ length: 20 }, (_, level) => level));
for (const row of rows) {
  test(`真实Go规则逐指令验证发送过滤 level=${row.level}`, async t => {
    const { app, requests } = await gameFixture(t, request => request.bid ? row.content : rows[0].content);
    const result = await app.invoke(app.events.privateMessage({ userId: 'presentation', platform: 'qq-bot' }), async () => {
      await startFeatureVisibility();
      const md = Format.createMarkdown().addText('功能入口');
      for (const alias of Object.keys(row.content.commandFeatures!)) md.addButton(alias, { data: '/' + alias });
      await useMessage()[0].send({ format: Format.create().addMarkdown(md) });
    });
    assert.equal(result.messages.length, 1);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    assert.deepEqual(inspectMessage(result.messages[0].nodes).commands.sort(), row.allowed);
    assert.equal(requests.length, 2, 'one startup read plus one current-player read');
  });
}

test('真实 Go 天书展示新境界门槛并在实际解锁后放行指令', async t => {
  const content = rows[6].content;
  const { app } = await gameFixture(t, request => request.path.includes('/business/') ? businessEnvelope(request.bid, content) : content);
  await app.invoke(app.events.privateMessage(), startFeatureVisibility);

  const viewAt = async (command: string) => {
    const result = await app.runHandler(tianshu, app.events.privateMessage({ userId: 'presentation', platform: 'qq-bot', text: command }));
    assert.equal(result.messages.length, 1);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    return inspectMessage(result.messages[0].nodes);
  };

  for (const stageName of ['炼气', '筑基', '金丹', '元婴', '通用']) {
    const stage = content.featureCatalog!.find(group => group.stageName === stageName)!;
    const activeFeatures = stage.features.filter(feature => !mentionsRetiredFeature(feature.name));
    const total = stageName === '炼气'
      ? Math.ceil(new Set(activeFeatures.map(feature => feature.realm)).size / 2)
      : Math.ceil(activeFeatures.length / 6);
    let combined = '';
    for (let page = 1; page <= total; page++) {
      const command = `/天书 ${stageName} ${page}`;
      const view = await viewAt(command);
      combined += view.text;
      if (page < total) assert.ok(view.commands.includes(`/天书 ${stageName} ${page + 1}`));
    }
    for (const feature of activeFeatures) assert.ok(combined.includes(feature.name), feature.id);
    assert.ok(!combined.includes('海外仙岛'));
  }

  const refining = await viewAt('/天书 炼气七层');
  assert.match(refining.text, /炼气七层/);
  assert.match(refining.text, /登天梯/);
  const foundation = await viewAt('/天书 筑基');
  assert.ok(foundation.text.includes('筑基初期'));
  assert.equal(rows[6].allowed.includes('/登天挑战'), false);
  assert.equal(rows[7].allowed.includes('/登天挑战'), true);
  assert.equal(rows[13].allowed.includes('/炼丹'), false);
  assert.equal(rows[14].allowed.includes('/炼丹'), true);
  assert.equal(rows[17].allowed.includes('/我的锻造'), false);
  assert.equal(rows[18].allowed.includes('/我的锻造'), true);
});
