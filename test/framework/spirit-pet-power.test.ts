import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { businessEnvelope, gameFixture } from './fixture';

const artifact = process.env.XIUXIAN_SPIRIT_PET_POWER_ARTIFACT_LIB;
const wire = process.env.XIUXIAN_SPIRIT_PET_POWER_WIRE;
const { default: router } = artifact
  ? await import(pathToFileURL(resolve(artifact, 'router.js')).href)
  : await import('../../src/router');

after(() => shutdownLogger());

test('the directory opens the spirit pet ranking and the ranking paginates', async t => {
  const commands = ['/战力排行榜', '/境界排行榜', '/灵宠战力榜'];
  const fallback = { page: 2, totalPages: 2, total: 7, items: [{ rank: 7, species: '万毒貂', realm: '筑基初期', owner: '青崖8', power: 128450 }] };
  const payload = wire ? JSON.parse(readFileSync(wire, 'utf8')).data.data : fallback;
  const { app, requests } = await gameFixture(t, request => {
    if (request.path.endsWith('.menu')) {
      return businessEnvelope(request.bid, commands.map((command, i) => ({
        ...(i === 0 ? { menuHint: '榜单说明' } : {}),
        menu: { group: i === 2 ? '灵宠' : '实力成长', label: command.slice(1), command, description: '查看榜单' }
      })));
    }
    if (request.body.messageText === '/灵宠战力榜') {
      return businessEnvelope(request.bid, { ...payload, page: 1 });
    }
    return businessEnvelope(request.bid, payload);
  });
  await app.mount({ responseRouter: router });
  for (const [input, expected, expectedCommands] of [
    ['/排行榜', '排行榜', ['/战力排行榜', '/灵宠战力榜', '/境界排行榜']],
    ['/灵宠战力榜', '主人：青崖8', ['/灵宠战力榜 2', '/排行榜']],
    ['/灵宠战力榜 2', '万毒貂', ['/灵宠战力榜 1', '/排行榜']]
  ] as const) {
    const result = await app.dispatch(app.events.groupMessage({ text: input, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    const view = inspectMessage(message.nodes);
    assert.ok(view.text.includes(expected), view.text);
    for (const command of expectedCommands) assert.ok(view.commands.includes(command), view.commands.join(','));
    if (input.endsWith(' 2')) {
      const score = new Intl.NumberFormat('zh-CN').format(payload.items[0].power);
      assert.ok(view.text.includes('战力：' + score), view.text);
      assert.ok(view.text.includes('排名：第 7 名'), view.text);
    }
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  }
  assert.deepEqual(requests.map(request => [request.path, request.body.arguments]), [
    ['/api/v2/robot/business/leaderboard.menu', {}],
    ['/api/v2/robot/business/leaderboard.spirit-pet-power', { page: 1 }],
    ['/api/v2/robot/business/leaderboard.spirit-pet-power', { page: 2 }]
  ]);
});

test('an empty leaderboard and an invalid page both have a return action', async t => {
  const { app, requests } = await gameFixture(t, request =>
    businessEnvelope(request.bid, { page: 1, totalPages: 1, total: 0, items: [] })
  );
  await app.mount({ responseRouter: router });
  for (const [command, expected] of [['/灵宠战力榜', '当前暂无上榜灵宠'], ['/灵宠战力榜 0', '用法：/灵宠战力榜 [页码]']]) {
    const result = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    const view = inspectMessage(message.nodes);
    assert.ok(view.text.includes(expected), view.text);
    assert.ok(view.commands.includes('/排行榜'));
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  }
  assert.equal(requests.length, 1);
});
