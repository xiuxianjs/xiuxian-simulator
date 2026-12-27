import '../helpers/close-config.mjs';
import { isWanhuafangEnabled } from '../../src/utils/appConfig';
import resGuide from '../../src/response/resGuide';
import type { GameEvent } from '../../src/types/event';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { after, before, mock, test } from 'node:test';
import { Format, getConfig, ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { goTestFixture } from '../helpers/go-fixture.mjs';
import { businessEnvelope, gameFixture } from './fixture';
import tianshu from '../../src/response/tianshu/res';
import router from '../../src/router';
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
      await useMessage(undefined, 'navigation')[0].send({ format: Format.create().addMarkdown(md) });
    });
    assert.equal(result.messages.length, 1);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    assert.deepEqual(inspectMessage(result.messages[0].nodes).commands.sort(), row.allowed);
    assert.equal(requests.length, 2, 'one startup read plus one current-player read');
  });
}

test('新角色可从资料进入洞府，群聊和私聊的仓库均在炼气四层开放', async t => {
  for (const [level, isPrivate] of [[1, true], [1, false], [4, true], [4, false]] as const) {
    const content = rows[level].content;
    const allFeatures = content.featureCatalog!.flatMap(group => group.features);
    const features = Object.fromEntries(allFeatures.map(feature => [feature.id, {
      realmReached: feature.realmReached, requiredRealm: feature.realm, lockedReason: ''
    }]));
    const { app, requests } = await gameFixture(t, request => {
      if (request.path.includes('/content/tianshu')) return request.bid ? content : rows[0].content;
      if (request.path.endsWith('/home-overview')) {
        const resource = { current: 10, cap: 100, regenIntervalMinutes: 5 };
        const realmName = level === 1 ? '炼气一层' : '炼气四层';
        const access = Object.fromEntries(['canUseSecondLayerFeature', 'canUseFifthLayerFeature', 'canUseSpar', 'canUseMeridian', 'canUseProfessionAndCave',
          'canUseSoulArtifact', 'canUseSoulPath', 'canAdvanceSoulArtifact', 'canJoinAlchemyGuide', 'canUseRobberyLikePvp', 'canJoinMasterAsDisciple', 'canAcceptDisciple']
          .map(key => [key, false]));
        return businessEnvelope(request.bid, {
          profile: {
            found: true, user: { id: 1, name: '测试道友', gender: 1, signature: '', experience: 10, qiValue: 10, mentalValue: 10, realmId: 1, createdAt: null, lastCheckInTime: null },
            realm: { id: 1, name: realmName, level, stageLevel: 1, experienceLimit: 100 },
            title: null, themeConfig: null, foundationPrefix: null, mental: resource, qi: resource, access,
            homeView: { realmName, experienceText: '10/100', qiRecoverText: '恢复中', mentalRecoverText: '恢复中', isEarlyStarter: true },
            isNewcomer: true, canStoreGreenBottle: false, absenceDays: null, combatPower: 20
          },
          presentationAccess: { gateVersion: content.gateVersion, features: Object.fromEntries(allFeatures.map(feature => [feature.id, feature.realmReached && feature.visible])) },
          notifications: [], atmosphere: { text: null, kind: 'none' }
        });
      }
      if (request.path.endsWith('/cave.overview')) return businessEnvelope(request.bid, { features, meditationAutoBoost: false });
      return businessEnvelope(request.bid, { triggered: false, pending: null });
    });
    const event = (text: string) => {
      const args = { text, userId: 'presentation', platform: 'qq-bot' };
      return isPrivate ? app.events.privateMessage(args) : app.events.groupMessage(args);
    };
    await app.mount({ responseRouter: router });
    await app.invoke(event(''), startFeatureVisibility);

    const profile = await app.dispatch(event('/我的资料'));
    assert.equal(profile.messages.length, 1);
    const entry = inspectMessage(profile.messages[0].nodes).commands.find(command => command === '/我的洞府');
    assert.ok(entry);

    const cave = await app.dispatch(event(entry));
    assert.equal(cave.messages.length, 1, JSON.stringify({ level, isPrivate, errors: cave.errors, actions: cave.actions,
      requests: requests.map(request => request.path) }));
    const view = inspectMessage(cave.messages[0].nodes);
    assert.match(view.text, /我的洞府/);
    assert.equal(view.commands.includes('/洞府仓库'), level >= 4);
    assert.equal(view.text.includes('开放条件：炼气四层'), level < 4);
    assert.doesNotMatch(view.text, /炼丹房|灵药园|锻造坊|灵塘|护府阵法/);
    assert.equal(requests.filter(request => request.path.endsWith('/cave.overview')).length, 1);
  }
});

test('真实 Go 天书展示新境界门槛并在实际解锁后放行指令', async t => {
  const content = rows[6].content;
  // This assertion enumerates all active catalogue entries, including the optional shop.
  const { app } = await gameFixture(t, request => request.path.includes('/business/') ? businessEnvelope(request.bid, content) : content, 200, { wanhuafang: { enabled: true } });
  await app.invoke(app.events.privateMessage(), startFeatureVisibility);

  const viewAt = async (command: string) => {
    const result = await app.runHandler(tianshu, app.events.privateMessage({ userId: 'presentation', platform: 'qq-bot', text: command }));
    assert.equal(result.messages.length, 1);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    return inspectMessage(result.messages[0].nodes);
  };

  for (const stageName of ['炼气', '筑基', '金丹', '元婴', '通用']) {
    const stage = content.featureCatalog!.find(group => group.stageName === stageName)!;
    const activeFeatures = stage.features.filter(feature => !mentionsRetiredFeature(feature.name) && (feature.id !== 'wanhuafang' || isWanhuafangEnabled()));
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
  for (const level of [1, 3, 4]) {
    assert.ok(rows[level].allowed.includes('/我的洞府'));
    assert.ok(rows[level].allowed.includes('/洞府'));
    assert.equal(rows[level].allowed.includes('/洞府仓库'), level === 4);
  }
  assert.equal(rows[6].allowed.includes('/登天挑战'), false);
  assert.equal(rows[7].allowed.includes('/登天挑战'), true);
  assert.equal(rows[13].allowed.includes('/炼丹'), false);
  assert.equal(rows[14].allowed.includes('/炼丹'), true);
  assert.equal(rows[17].allowed.includes('/我的锻造'), false);
  assert.equal(rows[18].allowed.includes('/我的锻造'), true);
});

for (const legacy of [false, true]) {
  test(`凡人群聊保留引气和新业务按钮（${legacy ? '旧目录' : '当前目录'}）`, async t => {
    const content = structuredClone(rows[0].content);
    assert.equal(content.commandFeatures?.['引气入体'], 'account');
    if (legacy) delete content.commandFeatures!['引气入体'];
    const { app, requests } = await gameFixture(t, () => content);
    const command = { prefix: '修仙', space: true, format: { enabled: true, match: '^[/#＃!！]\\s*', replacement: '' } };
    app.configure({ ...app.run(() => getConfig().value), apps: { 'xiuxian-game': { command } } });
    const event = app.events.groupMessage({ text: '修仙 我是', userId: 'presentation', platform: 'qq-bot' });
    const result = await app.invoke(event, async () => {
      await startFeatureVisibility();
      await resGuide(event as GameEvent, {
        reason: 'GUIDE',
        replies: [{
          title: '仙途初启 · 引气入体', heading: '', text: '当前境界：凡人', advice: [],
          buttons: [{ label: '引气入体', command: '/引气入体' }, { label: '新操作', command: '/未登记教学入口' }]
        }]
      } as never);
    }, 'xiuxian-game');
    assert.equal(requests.length, 1, '业务回执只读启动目录，无玩家权限请求');
    assert.equal(result.messages.length, 1);
    const buttons = result.messages[0].nodes.flatMap(node =>
      node.type === 'ButtonGroup' || node.type === 'BT.group' ? node.value.flatMap(row => row.value) : []
    );
    assert.deepEqual(buttons.map(b => b.options?.data), ['修仙 引气入体', '修仙 未登记教学入口']);
    assert.equal(buttons[0].options?.autoEnter, true);
  });
}
