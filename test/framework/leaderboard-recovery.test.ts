import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import menu from '../../src/response/leaderboard/res';
import realm from '../../src/response/leaderboard/realm/res';
import regionRealm from '../../src/response/leaderboard/realm/regionRes';
import popularity from '../../src/response/leaderboard/popularity/res';
import battle from '../../src/response/battle/leaderboard/res';
import regionBattle from '../../src/response/battle/leaderboard/regionRes';
import alchemy from '../../src/response/alchemy/leaderboard/res';
import storyline from '../../src/response/storyline/leaderboard/res';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });
const entries = [
  { handler: menu, op: 'leaderboard.menu', command: '/排行榜', args: {} },
  { handler: realm, op: 'leaderboard.realm', command: '/境界排行榜', args: {} },
  { handler: regionRealm, op: 'leaderboard.realm-region', command: '/区境界排行榜', args: {} },
  { handler: popularity, op: 'leaderboard.popularity', command: '/人气排行榜', args: {} },
  { handler: battle, op: 'leaderboard.battle', command: '/战力排行榜', args: { page: '1', top50: true } },
  { handler: regionBattle, op: 'leaderboard.battle-region', command: '/区战力排行榜', args: { page: '1', top50: true } },
  { handler: alchemy, op: 'leaderboard.alchemy', command: '/丹师排行榜', args: { page: '1', top50: true } },
  { handler: storyline, op: 'leaderboard.storyline', command: '/主线排行榜', args: { input: '/主线排行榜', top50: true } }
];
for (const entry of entries) for (const isPrivate of [false, true]) for (const mode of ['http', 'feedback', 'structured', 'malformed']) {
  test(`${entry.op} ${mode} private=${isPrivate}`, async t => {
    const { app, requests } = await gameFixture(t, request => {
      if (mode === 'http') return { code: 'CONFLICT', message: '原查询失败' };
      if (mode === 'malformed') return businessEnvelope(request.bid, {});
      return businessEnvelope(request.bid, undefined, [{ title: '', heading: '', text: '原查询失败', blocks: [{ text: '原查询失败', quoted: false }, { text: '原说明', quoted: true }], quote: '原引用', buttons: [{ label: '原返回', command: '/我' }], advice: mode === 'structured' ? [{ command: '/我的信息', description: '原服务建议' }] : [] }]);
    }, mode === 'http' ? 409 : 200);
    const event = isPrivate ? app.events.privateMessage({ text: entry.command, platform: 'qq-bot' }) : app.events.groupMessage({ text: entry.command, platform: 'qq-bot' });
    const result = await app.runHandler(entry.handler, event);
    const view = inspectMessage(result.messages[0].nodes);
    assert.equal(requests.length, 1);
    assert.ok(requests[0].path.endsWith('/' + entry.op));
    assert.deepEqual(requests[0].body.arguments, entry.args);
    assert.ok(requests[0].idempotencyKey);
    assert.equal(result.messages.length, 1);
    if (mode !== 'malformed') assert.equal(view.text.split('原查询失败').length - 1, 1);
    if (mode === 'feedback' || mode === 'structured') {
      for (const text of ['原说明', '原引用']) assert.ok(view.text.includes(text), view.text);
      assert.ok(view.commands.includes('/我'));
    }
    if (mode === 'structured') { assert.ok(view.text.includes('原服务建议')); assert.ok(view.commands.includes('/我的信息')); }
    else { assert.ok(view.text.includes('查询失败不能说明排名下降或数据清零'), view.text); assert.ok(view.commands.includes('/排行榜')); }
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  });
}
for (const entry of entries.slice(1)) for (const isPrivate of [false, true]) {
  test(`${entry.op} actual fifth-layer refusal has growth path private=${isPrivate}`, async t => {
    const reason = '炼气五层及以上方可开启该功能，当前境界：炼气四层';
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, undefined, [{ title: '', heading: '', text: reason, buttons: [{ label: '我的境界', command: '/我的境界' }], advice: [] }]));
    const event = isPrivate ? app.events.privateMessage({ text: entry.command, platform: 'qq-bot' }) : app.events.groupMessage({ text: entry.command, platform: 'qq-bot' });
    const result = await app.runHandler(entry.handler, event);
    const view = inspectMessage(result.messages[0].nodes);
    assert.equal(requests.length, 1);
    assert.ok(view.text.includes(reason));
    for (const command of ['/我的信息', '/查看主线', '/我的境界', '/闭关']) assert.ok(view.commands.includes(command), view.commands.join(','));
    assert.ok(view.text.includes('已三星通关的关卡'));
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  });
}
const realmEmpty = { canUseFifthLayerFeature: true, canUseSpar: false, realmName: '炼气五层', region: '一区', list: [], self: null, nearby: [] };
const emptyData = (op: string) => op === 'leaderboard.popularity' ? { canUseFifthLayerFeature: true, realmName: '炼气五层', items: [], self: null, nearby: [] }
  : op === 'leaderboard.storyline' ? { access: { ok: true, realmName: '炼气五层' }, leaderboard: { page: 1, total: 0, totalPages: 1, items: [], nearby: [], self: null } }
  : op === 'leaderboard.alchemy' ? { access: { canAccess: true, realmName: '炼气五层' }, page: 1, pageSize: 10, total: 0, totalPages: 1, items: [], nearby: [], self: null }
  : op.includes('battle') ? { access: { ok: true, canUseSpar: false, realmName: '炼气五层', region: '一区' }, leaderboard: { page: 1, total: 0, totalPages: 1, time: null, building: false, complete: true, list: [], nearby: [], self: null } }
  : realmEmpty;
for (const entry of entries.slice(1)) for (const isPrivate of [false, true]) {
  test(`${entry.op} empty is not data loss private=${isPrivate}`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, emptyData(entry.op)));
    const event = isPrivate ? app.events.privateMessage({ text: entry.command, platform: 'qq-bot' }) : app.events.groupMessage({ text: entry.command, platform: 'qq-bot' });
    const result = await app.runHandler(entry.handler, event);
    const view = inspectMessage(result.messages[0].nodes);
    assert.equal(requests.length, 1);
    assert.ok(view.text.includes('当前展示范围暂无排行记录'), view.text);
    assert.ok(view.commands.includes('/排行榜'));
    if (entry.op.includes('battle')) { assert.ok(!view.text.includes('正在统计中')); assert.ok(!view.text.includes('首次统计中')); }
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  });
}
for (const entry of [entries[4], entries[5]]) for (const isPrivate of [false, true]) for (const state of ['building', 'page']) {
  test(`${entry.op} ${state} private=${isPrivate}`, async t => {
    const data = { access: { ok: true, canUseSpar: false, realmName: '炼气五层', region: '一区' }, leaderboard: { page: 2, total: state === 'page' ? 12 : 0, totalPages: 2, time: 123, building: state === 'building', complete: true, list: [], nearby: [], self: null } };
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
    const event = isPrivate ? app.events.privateMessage({ text: entry.command + ' 2', platform: 'qq-bot' }) : app.events.groupMessage({ text: entry.command + ' 2', platform: 'qq-bot' });
    const result = await app.runHandler(entry.handler, event);
    const view = inspectMessage(result.messages[0].nodes);
    assert.equal(requests.length, 1);
    assert.deepEqual(requests[0].body.arguments, { page: '2', top50: true });
    assert.ok(view.text.includes('统计时间'));
    if (state === 'building') { assert.ok(view.text.includes('服务端正在统计')); assert.ok(view.commands.includes('/排行榜')); }
    else { assert.ok(view.text.includes('当前榜单共 12 人')); assert.ok(view.commands.includes(entry.command)); assert.ok(!view.text.includes('正在统计中')); }
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  });
}
for (const isPrivate of [false, true]) for (const reason of ['你当前没有归属区，无法查看区排行。', '区境界排行榜参数无效，请使用原入口']) {
  test(`regional refusal ${reason} private=${isPrivate}`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, undefined, [{ title: '', heading: '', text: reason, buttons: [], advice: [] }]));
    const event = isPrivate ? app.events.privateMessage({ text: '/区境界排行榜', platform: 'qq-bot' }) : app.events.groupMessage({ text: '/区境界排行榜', platform: 'qq-bot' });
    const result = await app.runHandler(regionRealm, event);
    const view = inspectMessage(result.messages[0].nodes);
    assert.equal(requests.length, 1);
    assert.ok(view.text.includes(reason));
    assert.ok(view.commands.includes(reason.includes('归属区') ? '/境界排行榜' : '/区境界排行榜'));
    assert.ok(!view.commands.includes('/闭关'));
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  });
}
for (const entry of entries) for (const isPrivate of [false, true]) {
  test(`${entry.op} valid data retains authorized rows and actions private=${isPrivate}`, async t => {
    const row = { rank: 1, uid: 88, name: '原道友', realmName: '筑基', realmLevel: 10, experience: 123, popularity: 4, power: 555, totalStars: 6 };
    const data = entry.handler === menu ? [{ menuHint: '原目录提示', menu: { group: '实力成长', label: '原榜单', command: '/境界排行榜', description: '原描述' } }]
      : entry.handler === realm || entry.handler === regionRealm ? { ...realmEmpty, list: [row] }
        : entry.handler === popularity ? { canUseFifthLayerFeature: true, realmName: '筑基', items: [row], self: null, nearby: [] }
          : entry.handler === alchemy ? { access: { canAccess: true, realmName: '筑基' }, page: 1, pageSize: 10, total: 1, totalPages: 1, items: [{ rank: 1, playerId: 88, name: '原道友', title: '丹师', level: 2, exp: 123, totalCrafts: 4, successCount: 3, successRate: '75', canLike: false }], nearby: [], self: null }
            : entry.handler === storyline ? { access: { ok: true, realmName: '筑基' }, leaderboard: { page: 1, total: 1, totalPages: 1, items: [row], nearby: [], self: null } }
              : { access: { ok: true, canUseSpar: false, realmName: '筑基', region: '一区' }, leaderboard: { page: 1, total: 1, totalPages: 1, time: 123, building: false, complete: true, list: [row], nearby: [], self: null } };
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
    const event = isPrivate ? app.events.privateMessage({ text: entry.command, platform: 'qq-bot' }) : app.events.groupMessage({ text: entry.command, platform: 'qq-bot' });
    const result = await app.runHandler(entry.handler, event);
    const view = inspectMessage(result.messages[0].nodes);
    assert.equal(requests.length, 1);
    assert.deepEqual(requests[0].body.arguments, entry.args);
    assert.ok(!view.text.includes('建议：'));
    if (entry.handler === menu) {
      assert.ok(view.text.includes('境界榜'));
      assert.ok(!view.text.includes('原目录提示'));
      assert.ok(!view.text.includes('原榜单'));
      const markdown = result.messages[0].nodes.find(node => node.type === 'Markdown');
      assert.ok(markdown && Array.isArray(markdown.value));
      const row = markdown.value.find(node => node.type === 'MD.blockquote');
      assert.ok(row?.type === 'MD.blockquote' && Array.isArray(row.value));
      assert.ok(row.value.some(node => node.type === 'MD.bold' && node.value === '修为战力'));
      const button = row.value.find(node => node.type === 'MD.button');
      const description = row.value.find(node => node.type === 'MD.text' && node.value === '说明：原描述');
      assert.ok(button?.type === 'MD.button' && button.options);
      assert.equal(description, undefined);
      assert.equal(button.value, '‹境界榜›');
      assert.equal(button.options.data, '/境界排行榜');
      assert.equal(button.options.autoEnter, false);
    } else {
      assert.ok(view.text.includes('原道友'));
      assert.ok(view.text.includes('原道友 #88'));
      assert.ok(view.text.includes('排名：第 1 名'));
      assert.ok(view.commands.includes('/排行榜'));
      assert.ok(view.commands.includes('/查看信息 88'));
      assert.ok(!view.commands.some(command => command.startsWith('/比试 ')));
      if (entry.handler === battle || entry.handler === regionBattle) assert.ok(view.text.includes('555'));
      if (entry.handler === realm || entry.handler === regionRealm) assert.ok(view.text.includes('123'));
      if (entry.handler === alchemy) { assert.ok(view.text.includes('成功率：75%')); assert.ok(!view.commands.some(command => command.startsWith('/点赞人气 '))); }
      if (entry.handler === storyline) assert.ok(view.text.includes('星数：6'));
    }
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  });
}
for (const isPrivate of [false, true]) {
  test(`storyline ignored invalid input has a recovery bubble private=${isPrivate}`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, { outcome: 'ignored' }));
    const text = '/主线排行榜 abc';
    const event = isPrivate ? app.events.privateMessage({ text, platform: 'qq-bot' }) : app.events.groupMessage({ text, platform: 'qq-bot' });
    const result = await app.runHandler(storyline, event);
    const view = inspectMessage(result.messages[0].nodes);
    assert.equal(requests.length, 1);
    assert.deepEqual(requests[0].body.arguments, { input: text, top50: true });
    assert.ok(view.text.includes('页码无效'));
    assert.ok(view.commands.includes('/主线排行榜'));
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  });
}

for (const entry of [entries[1], entries[4]]) {
  test(`${entry.op} shows the regional switch only with a robot region`, async t => {
    const { app } = await gameFixture(t, request => {
      const region = String(request.body.messageText).endsWith(' 2') ? '17' : null;
      const data = entry.handler === realm
        ? { ...realmEmpty, region }
        : { access: { ok: true, canUseSpar: false, realmName: '筑基', region }, leaderboard: { page: 1, total: 0, totalPages: 1, time: null, building: false, complete: true, list: [], nearby: [], self: null } };
      return businessEnvelope(request.bid, data);
    });
    for (const hasRegion of [false, true]) {
      const event = app.events.groupMessage({ text: entry.command + (hasRegion ? ' 2' : ''), platform: 'qq-bot' });
      const result = await app.runHandler(entry.handler, event);
      assert.equal(result.messages.length, 1);
      const command = '/区' + entry.command.slice(1);
      assert.equal(inspectMessage(result.messages[0].nodes).commands.includes(command), hasRegion);
    }
  });
}

for (const entry of [entries[2], entries[5]]) {
  test(`${entry.op} directs official players back to the global leaderboard`, async t => {
    const globalCommand = '/' + entry.command.slice(2);
    const reason = '本区排行仅在世界服开放。';
    const { app } = await gameFixture(t, request => businessEnvelope(request.bid, undefined, [
      { title: entry.command.slice(1), heading: '', text: reason, buttons: [{ label: '查看全服排行', command: globalCommand }], advice: [] }
    ]));
    const event = app.events.privateMessage({ text: entry.command, platform: 'qq-bot' });
    const result = await app.runHandler(entry.handler, event);
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(view.text.includes(reason));
    assert.ok(view.commands.includes(globalCommand));
  });
}


test('both regional commands dispatch to their own leaderboard operation', async t => {
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, undefined, [
    { title: '', heading: '', text: '本区排行仅在世界服开放。', buttons: [], advice: [] }
  ]));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const [entry, isPrivate] of [[entries[2], true], [entries[5], false]] as const) {
    const event = isPrivate ? app.events.privateMessage({ text: entry.command, platform: 'qq-bot' }) : app.events.groupMessage({ text: entry.command, platform: 'qq-bot' });
    const result = await app.dispatch(event);
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    assert.ok(requests.at(-1)?.path.endsWith('/' + entry.op));
    assert.deepEqual(requests.at(-1)?.body.arguments, entry.args);
  }
});

test('人气榜新旧分页的名次、资料按钮、本人排名及旧指令一致', async t => {
  let data: unknown;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
  const rows = Array.from({ length: 51 }, (_, i) => ({ rank: i + 1, name: `道友${i + 1}`, uid: 101 + i, popularity: 80 - Math.floor(i / 2) }));

  for (const [token, page, count, rank] of [['', 1, 0, 0], ['榜首', 1, 17, 3], ['附近', 1, 50, 51], ['我的', 1, 50, 50], ['2', 2, 50, 1], ['99', 5, 17, 15]] as const) {
    const event = app.events.privateMessage({ text: `/人气排行榜 ${token}`.trim(), platform: 'qq-bot' });
    const start = Math.min(page - 1, Math.floor(Math.max(0, count - 1) / 10)) * 10;
    const items = rows.slice(0, count);

    data = { canUseFifthLayerFeature: true, realmName: '炼气五层', items, self: rank ? rows[rank - 1] : null, nearby: [] };
    const old = await app.runHandler(popularity, event);

    data = { total: count, items: items.slice(start, start + 10), ...(rank && rank <= 50 ? { selfRank: rank } : {}) };
    const current = await app.runHandler(popularity, event);

    assert.equal(requests.at(-1)?.listPage, `v1/${page}`);
    assert.deepEqual(requests.at(-1)?.body.arguments, {});
    assert.deepEqual(current.messages[0].nodes, old.messages[0].nodes);
    const view = inspectMessage(current.messages[0].nodes);

    assert.equal(view.text.includes('我的排名'), rank > 0 && rank <= 50);
    if (count) assert.ok(view.commands.includes(`/查看信息 ${101 + start}`));
  }
});

test('境界榜分页保留全服和本区入口、本人标记及比试点赞指令', async t => {
  let data: unknown;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
  const rows = Array.from({ length: 50 }, (_, i) => ({
    rank: i + 1, name: `榜友${i + 1}`, uid: i + 1, experience: 100000 - i, realmName: '金丹', realmLevel: 32
  }));

  for (const regional of [false, true]) {
    const handler = regional ? regionRealm : realm;
    const title = regional ? '区境界排行榜' : '境界排行榜';

    for (const [token, page, total, spar] of [['', 1, 0, false], ['我的', 1, 17, true], ['附近', 1, 50, false], ['2', 2, 50, true], ['99', 5, 17, false]] as const) {
      const event = app.events.privateMessage({ text: `/${title} ${token}`.trim(), platform: 'qq-bot' });
      const list = rows.slice(0, total);
      const first = Math.min(page - 1, Math.floor(Math.max(0, total - 1) / 10)) * 10;
      const hasRegion = regional || spar;

      data = { canUseFifthLayerFeature: true, canUseSpar: spar, realmName: '金丹', region: hasRegion ? '10' : null, list, self: list[0] ?? null, nearby: [] };
      const old = await app.runHandler(handler, event);

      data = {
        canUseSpar: spar, hasRegion, total, ...(total ? { selfRank: 1 } : {}),
        items: list.slice(first, first + 10).map(({ rank, uid, name, realmName, experience }) => ({ rank, uid, name, realmName, experience }))
      };
      const current = await app.runHandler(handler, event);

      assert.equal(requests.at(-1)?.listPage, `v1/${page}`);
      assert.deepEqual(requests.at(-1)?.body.arguments, {});
      assert.deepEqual(current.messages[0].nodes, old.messages[0].nodes);
      const { commands, text } = inspectMessage(current.messages[0].nodes);

      assert.equal(text.includes('我的排名'), total > 0);
      assert.ok(!commands.some(c => /^\/(比试|点赞人气) 1(?: |$)/.test(c)));
      if (total) {
        const uid = first + 2;

        assert.equal(commands.includes(`/比试 ${uid}`), spar);
        assert.ok(commands.includes(`/点赞人气 ${uid} ${regional ? 'regionRealm' : 'realm'}`));
      }
    }
  }
});
