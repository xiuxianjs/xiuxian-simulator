import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createResult, ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createTestApp } from '../helpers/media-app';
import encyclopedia from '../../src/response/encyclopedia/res';
import detail from '../../src/response/encyclopedia/detail/res';
import { createLoginReply } from '../../src/response/emailSecurity/login';
import { sendBattleResult } from '../../src/utils/battleMemoryMessage';
import { useMessage } from '../../src/utils/useMessage';

after(() => shutdownLogger());

test('公开图鉴保留分类、编号及旧页码提示', async t => {
  const app = createTestApp({ config: { 'qq-bot': { app_id: '123456' } } });
  t.after(() => app.dispose());
  app.actions.on('message.send', () => [createResult(ResultCode.Ok, '已送达', { id: 'receipt' })]);

  async function render(text: string, isDetail = false, isPrivate = true) {
    const options = { text, platform: 'qq-bot', userId: 'unregistered' };
    const event = isPrivate ? app.events.privateMessage(options) : app.events.groupMessage(options);
    const result = await app.runHandler(isDetail ? detail : encyclopedia, event);
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const links = message.nodes.flatMap(node => node.type === 'BT.group' ? node.value.flatMap(row => row.value) : [])
      .filter(button => button.options?.type === 'link');
    assert.equal(links.length, 1);
    const url = new URL(String(links[0].options?.data));
    assert.equal(url.origin, 'https://tatian.alemonjs.com');
    assert.equal(url.pathname, '/');
    assert.equal(url.searchParams.get('nav'), 'encyclopedia');
    return { url, text: inspectMessage(message.nodes).text };
  }

  const home = 'https://tatian.alemonjs.com/?nav=encyclopedia';
  assert.equal((await render('/图鉴')).url.href, home);
  for (const category of ['道具', '材料', '装备', '天工', '功法', '本命', '秘境', '凶兽', '货币']) {
    assert.equal((await render(`#图鉴 ${category}`, false, false)).url.searchParams.get('category'), category);
  }
  assert.equal((await render('图鉴 装备 武器')).url.searchParams.get('subCategory'), '武器');
  assert.equal((await render('/图鉴 本命物')).url.searchParams.get('category'), '本命');
  const direct = await render('/图鉴详情 装备 0001', true);
  assert.equal(direct.url.searchParams.get('category'), '装备');
  assert.equal(direct.url.searchParams.get('entryId'), '1');
  for (const text of ['/图鉴详情', '/图鉴详情 装备 0', '/图鉴详情 装备 9007199254740992', '/图鉴详情 未知 1', '/图鉴详情 装备 1 2']) {
    const invalid = await render(text, true);
    assert.equal(invalid.url.href, home);
    assert.match(invalid.text, /用法：/);
  }
  const legacyPage = await render('/图鉴 道具 丹药 p2');
  assert.equal(legacyPage.url.searchParams.get('subCategory'), '丹药');
  assert.equal(legacyPage.url.searchParams.has('page'), false);
  assert.match(legacyPage.text, /旧页码参数不再使用/);
});

test('图鉴未知或动态子分类留在网页选择，消息和链接不包含输入', async t => {
  const app = createTestApp({ config: { 'qq-bot': { app_id: '123456' } } });
  t.after(() => app.dispose());
  app.actions.on('message.send', () => [createResult(ResultCode.Ok, '已送达', { id: 'receipt' })]);
  for (const category of ['装备', '天工', '宝物']) {
    const result = await app.runHandler(encyclopedia, app.events.privateMessage({ text: `/图鉴 ${category} 回显占位词`, platform: 'qq-bot' }));
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(message.nodes);
    assert.match(view.text, /请在网页图鉴内选择可用子分类/);
    assert.doesNotMatch(view.text, /回显占位词/);
    const links = message.nodes.flatMap(node => node.type === 'BT.group' ? node.value.flatMap(row => row.value) : [])
      .filter(button => button.options?.type === 'link');
    assert.equal(links.length, 1);
    const url = new URL(String(links[0].options?.data));
    assert.equal(url.searchParams.get('category'), category);
    assert.equal(url.searchParams.has('subCategory'), false);
  }
});

test('图鉴新分类、宝物稀有度与模板详情可直达网页', async t => {
  const app = createTestApp({ config: { 'qq-bot': { app_id: '123456' } } });
  t.after(() => app.dispose());
  app.actions.on('message.send', () => [createResult(ResultCode.Ok, '已送达', { id: 'receipt' })]);
  for (const { category, subCategory, entryId } of [
    { category: '境界' }, { category: '称号' }, { category: '天赋' }, { category: '宝物', subCategory: '神话' },
    { category: '宝物', entryId: '601' }, { category: '灵宠' }, { category: '灵宠', entryId: '13' }
  ]) {
    const text = [entryId ? '/图鉴详情' : '/图鉴', category, subCategory, entryId].filter(Boolean).join(' ');
    const result = await app.runHandler(entryId ? detail : encyclopedia, app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    assert.match(message.text, /状态：公开资料，无需登录/);
    const links = message.nodes.flatMap(node => node.type === 'BT.group' ? node.value.flatMap(row => row.value) : [])
      .filter(button => button.options?.type === 'link');
    assert.equal(links.length, 1);
    const url = new URL(String(links[0].options?.data));
    assert.equal(url.origin, 'https://tatian.alemonjs.com');
    assert.equal(url.pathname, '/');
    assert.equal(url.searchParams.get('nav'), 'encyclopedia');
    assert.equal(url.searchParams.get('category'), category);
    assert.equal(url.searchParams.get('subCategory'), subCategory ?? null);
    assert.equal(url.searchParams.get('entryId'), entryId ?? null);
  }
});

for (const channelMode of [undefined, false, true]) {
  test(`online links preserve business parameters with channel_mode=${channelMode}`, async t => {
    const app = createTestApp({ config: { 'qq-bot': { app_id: '123456' }, 'xiuxian-game': { backend: { channel_mode: channelMode, api_url: 'https://channel.example.com', robot_auth_token: 'offline-token' } } } });
    t.after(() => app.dispose());
    app.actions.on('message.send', () => [createResult(ResultCode.Ok, '已送达', { id: 'receipt' })]);
    const event = app.events.privateMessage({ text: '/图鉴 装备 武器', platform: 'qq-bot', botId: '123456', userId: 'owner' });
    const browse = await app.runHandler(encyclopedia, event);
    const entry = await app.runHandler(detail, app.events.privateMessage({ text: '/图鉴详情 装备 123', platform: 'qq-bot', botId: '123456', userId: 'owner' }));
    const other = await app.runHandler(async () => {
      const [message] = useMessage();
      await sendBattleResult(message, { bid: event.UserId, isPrivate: true, bar: false }, [{ id: '战斗 /?#' }]);
      await message.send(createLoginReply({ code: 'OK', data: {
        playerId: 123, temporaryPassword: 'MDEyMzQ1Njc4OWFiY2RlZg', expiresAt: '2026-10-28T00:00:00Z', expiresIn: 1800
      } }, true, event.UserId));
    }, event);
    const urls: URL[] = [];
    for (const result of [browse, entry, other]) {
      assert.deepEqual(result.errors, []);
      assert.ok(result.messages.length > 0);
      for (const message of result.messages) {
        assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
        for (const node of message.nodes) {
          if (node.type !== 'BT.group') continue;
          for (const button of node.value.flatMap(row => row.value)) {
            if (button.options?.type === 'link') urls.push(new URL(String(button.options.data)));
          }
        }
      }
    }
    assert.equal(urls.length, 6);
    assert.equal(urls[5].origin, 'https://tatian.alemonjs.com');
    assert.equal(urls[5].pathname, '/loadout');
    assert.equal(urls[5].search, urls[3].search);
    assert.equal(urls[5].hash, urls[3].hash);
    for (const url of urls.slice(0, 2)) {
      assert.equal(url.origin, 'https://tatian.alemonjs.com');
      assert.equal(url.pathname, '/');
      assert.equal(url.searchParams.get('nav'), 'encyclopedia');
      assert.equal(url.searchParams.has('server'), false);
    }
    for (const url of urls.slice(2, 5)) {
      assert.equal(url.origin, 'https://tatian-online.alemonjs.com');
      assert.deepEqual(url.searchParams.getAll('server'), channelMode ? ['channel'] : url.pathname === '/login' ? ['official'] : []);
    }
    assert.equal(urls[0].searchParams.get('category'), '装备');
    assert.equal(urls[0].searchParams.get('subCategory'), '武器');
    assert.equal(urls[1].searchParams.get('entryId'), '123');
    assert.equal(decodeURIComponent(urls[2].pathname), '/components/battle-memory/战斗 /?#');
    assert.equal(urls[2].hash, '');
    assert.equal(urls[4].pathname, '/login');
    assert.equal(urls[4].searchParams.get('returnTo'), '/components/daily-helper');
    assert.equal(urls[4].searchParams.has('temporaryPassword'), false);
    assert.equal(urls[4].hash, urls[3].hash);
    assert.equal(urls[3].searchParams.has('temporaryPassword'), false);
    assert.deepEqual(Object.fromEntries(new URLSearchParams(urls[3].hash.slice(1))), {
      UID: '123', temporaryPassword: 'MDEyMzQ1Njc4OWFiY2RlZg'
    });
  });
}
