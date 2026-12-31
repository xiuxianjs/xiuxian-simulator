import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createTestApp } from '../helpers/media-app';
import axios from 'axios';
import { createGameRouter } from '../../src/router';

after(() => shutdownLogger());

for (const prefix of ['/', '#', '**']) {
test(`图鉴实际路由免登录且保留分类、详情和旧指令（前缀 ${prefix}）`, async t => {
  const app = createTestApp({ config: { processor: { repeated_user_time: 0 }, 'qq-bot': { app_id: '123' }, 'xiuxian-game': { commandPrefix: prefix, backend: { api_url: 'https://offline.invalid', robot_auth_token: 'offline' } } } });
  t.after(() => app.dispose());
  let reads = 0;
  t.mock.method(axios, 'create', () => { reads++; throw new Error('unexpected backend read'); });
  const routes = app.run(createGameRouter);
  await app.mount({ responseRouter: routes.router });
  for (const [text, category, entryId, subCategory, expected] of [
    ['图鉴', null, null, null, /无需登录/],
    ['图鉴 装备 武器', '装备', null, '武器', /分类：装备/],
    ['图鉴详情 道具 1', '道具', '1', null, /编号：#1/],
    ['图鉴详情 本命物 0001', '本命', '1', null, /编号：#1/],
    ['图鉴 本命物 p2', '本命', null, null, /旧页码参数不再使用/],
    ['图鉴 道具 丹药 p3', '道具', null, '丹药', /旧页码参数不再使用/],
    ['图鉴 道具 占位输入', '道具', null, null, /选择可用子分类/],
    ['图鉴 占位输入', null, null, null, /请选择有效/],
    ['图鉴详情 占位输入 1', null, null, null, /请选择有效/],
    ['图鉴详情', null, null, null, /请选择有效/],
    ['图鉴详情 道具 0', null, null, null, /请选择有效/],
    ['图鉴详情 道具 9007199254740992', null, null, null, /请选择有效/],
    ['图鉴详情 道具 1 占位输入', null, null, null, /请选择有效/]
  ] as const) {
    for (const privateChat of [false, true]) {
    const params = { text: prefix + text, platform: 'qq-bot' };
    const input = privateChat ? app.events.privateMessage(params) : app.events.groupMessage(params);
    assert.equal(routes.matchesGameCommand(input), true, text);
    const result = await app.dispatch(input);
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1, `${text}: ${JSON.stringify(result)}`);
    const view = inspectMessage(result.messages[0].nodes);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    assert.match(view.text, expected);
    assert.doesNotMatch(view.text, /占位输入/);
    const buttons = result.messages[0].nodes.flatMap(node => node.type === 'BT.group' ? node.value.flatMap(row => row.value) : []);
    const link = buttons.find(button => button.type === 'Button' && button.options?.data?.startsWith('https://'));
    assert.ok(link?.type === 'Button' && link.options?.data);
    const url = new URL(link.options.data);
    assert.equal(url.origin, 'https://tatian.alemonjs.com');
    assert.equal(url.searchParams.get('nav'), 'encyclopedia');
    assert.equal(url.searchParams.get('category'), category);
    assert.equal(url.searchParams.get('entryId'), entryId);
    assert.equal(url.searchParams.get('subCategory'), subCategory);
    assert.ok(!url.searchParams.has('page'));
    if (category) assert.ok(view.commands.includes(prefix + '图鉴'));
    assert.equal(reads,0);
    }
  }
});
}
