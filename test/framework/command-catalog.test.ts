import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createResult, ResultCode, shutdownLogger } from 'alemonjs';
import { COMMAND_CATALOG } from '../../src/response-apps/more/commandCatalog';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('更多和指令大全沿用统一入口和常用指令，兼容旧入口并支持分类翻页', async t => {
  const { app, requests } = await gameFixture(t, request =>
    businessEnvelope(request.bid, {
      registered: true,
      moreVisibleCommands: ['/珍宝楼', '/我的称号', '/我的回忆', '/我的故事', '/图鉴'],
      foldVisibleCommands: []
    })
  );
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  app.actions.on('message.send', () => [createResult(ResultCode.Ok, '已送达', { id: 'catalog-receipt' })]);

  const send = async (text: string, userId?: string) => {
    const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot', userId }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const markdown = message.nodes.flatMap(node => (node.type === 'Markdown' ? node.value : []));
    const nodes = markdown.flatMap(node => (node.type === 'MD.blockquote' && Array.isArray(node.value) ? node.value : [node]));
    const textNodes = nodes.flatMap(node => (node.type === 'MD.text' ? [node.value] : []));
    const quotes = markdown.filter(node => node.type === 'MD.blockquote' && Array.isArray(node.value));
    const catalogRows = quotes.flatMap(quote => {
      if (quote.type !== 'MD.blockquote' || !Array.isArray(quote.value)) return [];
      const heading = quote.value.find(node => node.type === 'MD.bold');
      const lines = quote.value.flatMap(node => node.type === 'MD.text' ? [node.value] : []);
      const category = lines.find(line => line.startsWith('分类：'));
      const purpose = lines.find(line => line.startsWith('用途：'));
      const parameters = lines.find(line => line.startsWith('参数：'));
      if (!category || !purpose || !parameters || !heading || !('value' in heading)) return [];
      return [`| ${category.slice(3)} | ${String(heading.value).split('、').map(command => '\`' + command + '\`').join('、')} | ${parameters.slice(3)==='无需参数'?'—':'\`'+parameters.slice(3)+'\`'} | ${purpose.slice(3)} |`];
    });
    if (catalogRows.length) {
      const searchIndex = markdown.findIndex(node => node.type === 'MD.button' && node.options?.data === '/指令搜索');
      assert.ok(searchIndex > markdown.findLastIndex(node => node.type === 'MD.blockquote'));
      const searchButton = markdown[searchIndex];
      assert.ok(searchButton.type === 'MD.button');
      assert.equal(searchButton.options?.autoEnter, false);
      assert.equal(markdown.filter(node => node.type === 'MD.button' && node.options?.data === '/指令搜索').length, 1);
    }
    return {
      buttons: nodes.flatMap(node => (node.type === 'MD.button' ? [node.options?.data] : [])),
      selected: nodes.flatMap(node => (node.type === 'MD.button' && node.value.startsWith('‹▸') ? [node.options?.data] : [])),
      rows: catalogRows.length ? catalogRows : undefined,
      text: textNodes.join('\n')
    };
  };

  const home = await send('/更多');
  assert.deepEqual(home.buttons.slice(0, 3), ['/指令大全', '/天书', '/修仙帮助']);
  assert.equal(home.buttons.filter(command => command === '/指令大全').length, 1);
  assert.deepEqual(home.buttons.slice(-5), ['/我的资料', '/安全中心', '/登录', '/任务设置', '/我的设置']);
  assert.ok(!home.buttons.includes('/更多 指令大全'));
  assert.deepEqual(await send('/折叠 2'), home);
  const trade = await send('/更多 交易');
  assert.ok(trade.buttons.includes('/珍宝楼'));
  assert.ok(trade.buttons.includes('/更多'));
  assert.ok(!trade.buttons.includes('/登录'));
  const profile = await send('/更多 个人资料');
  assert.ok(profile.buttons.includes('/我的称号'));
  assert.ok(!profile.buttons.some(x => x === '/我的回忆' || x === '/我的故事'));
  assert.ok(profile.buttons.includes('/更多 游戏资料'));
  assert.ok(!profile.buttons.includes('/更多 个人资料'));
  const requestsAfterMore = requests.length;

  const table = await send('/指令大全');
  assert.deepEqual(await send('/更多 指令大全'), table);
  assert.deepEqual(await send('/指令大全 1'), table);
  assert.equal(table.rows?.length, 10);
  assert.ok(!table.text.includes('`/指令大全`'));
  assert.equal(table.rows?.[0], '| 入门与资料 | `/更多` | `分类（可选）、页码（可选）` | 浏览游戏功能目录。 |');
  assert.deepEqual(table.buttons, [
    '/指令大全 1',
    '/指令大全 入门与资料 1',
    '/指令大全 角色与设置 1',
    '/指令大全 任务链与面板 1',
    '/指令大全 2',
    '/指令大全 分类',
    '/指令搜索',
    '/更多'
  ]);
  assert.deepEqual(table.selected, ['/指令大全 1']);
  assert.ok(table.buttons.includes('/指令大全 分类'));
  assert.ok(table.buttons.includes('/更多'));

  const index = await send('/指令大全 分类');
  assert.ok(index.buttons.includes('/指令大全 入门与资料'));
  assert.ok(index.buttons.includes('/指令大全 分类 2'));
  assert.ok(index.buttons.includes('/指令大全'));

  const first = await send('/指令大全 入门与资料');
  assert.equal(first.rows?.[0], table.rows?.[0]);
  assert.ok(!first.text.includes('`/指令大全`'));
  assert.ok(!first.text.match(/折叠|扩展/));
  assert.ok(first.buttons.includes('/指令大全 入门与资料 2'));
  assert.deepEqual(first.selected, ['/指令大全 入门与资料 1']);
  const switchCategory = first.buttons.find(button => button === '/指令大全 角色与设置 1');
  assert.ok(switchCategory);
  const switched = await send(switchCategory);
  assert.deepEqual(switched.selected, [switchCategory]);
  assert.ok(switched.rows?.every(row => row.startsWith('| 角色与设置 |')));
  assert.ok(switched.buttons.includes('/指令大全 角色与设置 2'));
  assert.ok(first.buttons.includes('/指令大全 分类'));

  const market = await send('/指令大全 交易与商店');
  assert.ok(market.rows?.some(row => row.includes('`/珍宝楼`')));
  assert.ok(market.rows?.some(row => row.includes('`/我的交易记录`')));
  assert.ok(!market.text.includes('/交易所'));
  const marketNext = await send('/指令大全 交易与商店 2');
  assert.ok(marketNext.rows?.some(row => row.includes('`/珍宝楼 搜索`')));
  assert.ok(marketNext.buttons.includes('/指令大全 交易与商店 1'));
  assert.deepEqual(marketNext.selected, ['/指令大全 交易与商店 1']);
  assert.ok(marketNext.rows?.every(row => row.startsWith('| 交易与商店 |')));

  const comeback = COMMAND_CATALOG.find(([, commands]) => commands.includes('/回归活动'));
  assert.ok(comeback?.[1].includes('/回归签到'));

  const unknown = await send('/指令大全 占位输入');
  assert.ok(unknown.text.includes('未找到该分类'));
  assert.ok(!unknown.text.includes('占位输入'));
  assert.ok(!unknown.buttons.some(button => button?.includes('占位输入')));

  const last = Math.ceil(COMMAND_CATALOG.filter(([, , , , worldServerOnly]) => !worldServerOnly).length / 10);
  assert.deepEqual(await send('/更多 指令大全 2'), await send('/指令大全 2'));
  const final = await send(`/指令大全 ${last + 1}`);
  assert.ok(final.rows?.at(-1)?.includes('`/结束客服`'));
  assert.ok(final.buttons.includes(`/指令大全 ${last - 1}`));
  assert.ok(!final.buttons.includes(`/指令大全 ${last + 1}`));
  assert.ok(table.buttons.includes('/指令搜索'));
  const worldServerSearch = await send('/指令搜索 按机器人归属');
  assert.ok(worldServerSearch.text.includes('没有找到匹配的指令'));
  const help = await send('/指令搜索');
  assert.ok(help.text.includes('/指令搜索 关键词'));

  const byDescription = await send('/指令搜索 首充档位');
  assert.match(byDescription.text, /状态：找到 1 项匹配指令/);
  assert.deepEqual(byDescription.rows, ['| 充值与权益 | `/充值 首充礼包` | `页码（可选）` | 查看首充档位礼包。 |']);
  const combined = await send('/指令搜索 交易 信誉');
  assert.ok(combined.rows?.some(row => row.includes('`/信誉分`')));
  assert.ok(!combined.text.includes('交易 信誉'));

  const byCategory = await send('/指令搜索 交易与');
  assert.equal(byCategory.rows?.length, 10);
  assert.ok(byCategory.rows?.every(row => row.startsWith('| 交易与商店 |')));
  const nextSearchPage = byCategory.buttons.find(button => button && /^\/指令搜索翻页 [a-f0-9]{24} 2$/.test(button));
  assert.ok(nextSearchPage);
  assert.ok([...nextSearchPage].length <= 80);
  assert.ok(!byCategory.buttons.some(button => button?.includes('交易与')));
  const searchSecond = await send(nextSearchPage);
  assert.ok(searchSecond.rows?.length);
  assert.ok(searchSecond.rows?.every(row => row.startsWith('| 交易与商店 |')));
  assert.notDeepEqual(searchSecond.rows, byCategory.rows);
  assert.ok(searchSecond.buttons.includes('/指令大全'));

  const foreign = await send(nextSearchPage, 'another-player');
  assert.equal(foreign.rows, undefined);
  assert.ok(foreign.text.includes('搜索结果已失效'));
  assert.deepEqual(foreign.buttons, ['/指令搜索', '/指令大全', '/更多']);
  const group = await app.dispatch(app.events.groupMessage({ text: nextSearchPage, platform: 'qq-bot' }));
  assert.equal(group.messages.length, 1);
  assert.match(group.messages[0].text, /搜索结果已失效/);
  const expired = await send('/指令搜索翻页 ' + '0'.repeat(24) + ' 2');
  assert.match(expired.text, /搜索结果已失效/);
  assert.deepEqual(expired.buttons, ['/指令搜索', '/指令大全', '/更多']);
  const long = await send('/指令搜索 ' + '占'.repeat(81));
  assert.match(long.text, /关键词最多 80 个字符/);
  assert.doesNotMatch(long.text, /占{2}/);

  for (const keyword of ['占位输入', '/珍宝楼', '排序（可选）']) {
    const noMatch = await send(`/指令搜索 ${keyword}`);
    assert.equal(noMatch.rows, undefined);
    assert.ok(noMatch.text.includes('没有找到匹配的指令'));
    assert.ok(!noMatch.text.includes(keyword));
    assert.ok(!noMatch.buttons.some(button => button?.includes(keyword)));
  }

  assert.equal(requests.length, requestsAfterMore);
});

test('新春之外不再响应个人故事、回忆指令，旧菜单也不能恢复入口', async t => {
  const { app, requests } = await gameFixture(t, () => { throw new Error('不应发起个人历史查询'); });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const text of ['/我的故事', '/我的回忆']) {
    assert.ok(!JSON.stringify(COMMAND_CATALOG).includes(text));
    for (const make of [app.events.groupMessage, app.events.privateMessage]) {
      const result = await app.dispatch(make({ text, platform: 'qq-bot' }));
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 0);
    }
  }
  assert.equal(requests.length, 0);
});
