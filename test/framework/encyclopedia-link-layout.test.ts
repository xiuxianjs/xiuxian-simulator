import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage, createTestApp } from 'alemonjs/testing';
import axios from 'axios';
import browse from '../../src/response/encyclopedia/res';
import detail from '../../src/response/encyclopedia/detail/res';

after(() => shutdownLogger());

test('图鉴处理器保留公开网页链接与安全返回入口，不请求登录或游戏数据', async t => {
  const app = createTestApp({ config: { 'qq-bot': { app_id: '123' } } });
  t.after(() => app.dispose());
  t.mock.method(axios, 'create', () => { throw new Error('unexpected backend read'); });
  for (const [text, category, entryId] of [
    ['/图鉴', null, null], ['/图鉴 装备 武器', '装备', null], ['/图鉴详情 道具 1', '道具', '1'],
    ['/图鉴 本命物 p2', '本命', null], ['/图鉴详情 占位输入 1', null, null]
  ] as const) {
    const result = await app.runHandler(text.startsWith('/图鉴详情') ? detail : browse, app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.doesNotMatch(view.text, /占位输入/);
    const buttons = result.messages[0].nodes.flatMap(node => node.type === 'BT.group' ? node.value.flatMap(row => row.value) : []);
    const link = buttons.find(button => button.type === 'Button' && button.options?.data?.startsWith('https://'));
    assert.ok(link?.type === 'Button' && link.options?.data);
    const url = new URL(link.options.data);
    assert.equal(url.searchParams.get('nav'), 'encyclopedia');
    assert.equal(url.searchParams.get('category'), category);
    assert.equal(url.searchParams.get('entryId'), entryId);
    if (category) assert.ok(view.commands.includes('/图鉴'));
  }
});
