import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('同境战力榜 renders service ranks and navigates through the real QQ handler', async t => {
  const row = { uid: 1826, name: '林照夜', rank: 11, power: 1392000 };
  const { app, requests } = await gameFixture(t, request =>
    businessEnvelope(
      request.bid,
      request.path.endsWith('/leaderboard.menu')
        ? [{ menuHint: '排行榜', menu: { group: '实力成长', label: '同境战力榜', command: '/同境战力榜', description: '同大境界战力排名' } }]
        : {
            access: { ok: true, canUseSpar: false, realmName: '元婴', region: null },
            leaderboard: { list: [row], self: row, nearby: [], time: 1797076800000, page: 2, totalPages: 3, total: 23, building: false, complete: true }
          }
    )
  );
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const menu = await app.dispatch(app.events.groupMessage({ text: '/排行榜', platform: 'qq-bot' }));
  assert.ok(inspectMessage(menu.messages[0].nodes).commands.includes('/同境战力榜'));
  const result = await app.dispatch(app.events.groupMessage({ text: '/同境战力榜 2', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(requests.length, 2);
  assert.ok(requests[1].path.endsWith('/leaderboard.battle-realm'));
  assert.equal(requests[1].body.messageText, '/同境战力榜 2');
  assert.deepEqual(requests[1].body.arguments, {});
  assert.equal(result.messages.length, 1);
  const view = inspectMessage(result.messages[0].nodes);

  for (const fact of ['同境战力榜', '境界：元婴 · 我的排名：第 11 名', '林照夜 #1826', '排名：第 11 名 · 战力：']) {
    assert.ok(view.text.includes(fact), view.text);
  }
  for (const command of ['/同境战力榜 1', '/同境战力榜 3', '/排行榜', '/战力排行榜']) {
    assert.ok(view.commands.includes(command), view.commands.join(','));
    assert.ok([...command].length <= 80);
  }
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
});
