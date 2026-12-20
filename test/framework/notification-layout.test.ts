import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, mock, test } from 'node:test';
import { createResult, onResponse, ResultCode, shutdownLogger, useMessage } from 'alemonjs';
import { createTestApp, inspectMessage } from 'alemonjs/testing';
import { createMarkdownText } from '../../node_modules/@alemonjs/qq-bot/lib/format.js';
import { flyMailNoticeData } from '../../src/utils/flyMailPresentation';
import { notificationNoticeData } from '../../src/notification/presentation';
import robberyRecords from '../../src/response/robberyRecord/res';
import pkReport from '../../src/response/pkReport/res';
import notificationHistory from '../../src/response/notification/history/res';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(() => { mock.timers.reset(); shutdownLogger(); });

// Inspect structural newline nodes as well as text: a long Text node containing
// escape characters is insufficient proof that the platform receives lines.
function quoteLines(nodes: NonNullable<Parameters<typeof inspectMessage>[0]>) {
  return nodes.flatMap(node => node.type === 'Markdown' ? node.value.filter(child => child.type === 'MD.blockquote').map(child => {
    assert.ok(Array.isArray(child.value));
    return child.value as Array<{ type: string; value?: unknown }>;
  }) : []);
}

function assertSeparateActionLine(nodes: Parameters<typeof quoteLines>[0]) {
  const [quote] = quoteLines(nodes);
  const firstButton = quote.findIndex(node => node.type === 'MD.button');
  assert.ok(firstButton > 0);
  const lastNewline = quote.slice(0, firstButton).map(node => node.type).lastIndexOf('MD.newline');
  assert.ok(lastNewline >= 0);
  assert.ok(quote.slice(lastNewline + 1, firstButton).every(node => node.type === 'MD.text' && String(node.value).trim() === ''));
  const rendered = nodes.flatMap(node => node.type === 'Markdown' ? [createMarkdownText(node.value)] : []).join('\n');
  const actionLines = rendered.split('\n').filter(line => line.includes('<qqbot-cmd-'));
  assert.equal(actionLines.length, 1);
  assert.match(actionLines[0], /^>\s*<qqbot-cmd-/);
  assert.equal(actionLines[0].replace(/<qqbot-cmd-(?:input|enter)\b[^>]*\/>/g, '').replace(/^>\s*/, '').trim(), '');
}

test('模板通知保持具体标题、独立换行与战报操作，匹配超时不提供重新排队入口', async t => {
  const app = createTestApp();
  t.after(() => app.dispose());
  for (const privateChat of [true, false]) {
    for (const row of [
      { source: 'pk.ordinary', title: '受到打劫', body: '普通被打战报 #42\n\n反击截止：2026-10-22 10:00:00（北京时间）\n物品：原物暂存中', command: '/争夺战报 42' },
      { source: 'team.match', title: '组队匹配超时', body: '匹配超时\n目标：主线 桃花镇', command: '/查看秘境' },
      { source: 'spirit-pet.life-low', title: '灵宠余寿提醒', body: '灵宠：赤纹狐 #15\n剩余寿命：生成提醒时 2 小时 10 分钟。', command: '/灵宠详情 15' },
      { source: 'guild.red_packet.sent', title: '宗门有新红包', body: '宗门有新的灵石红包。', command: '/宗门红包' },
      { source: 'guild.dissolve', title: '宗门已解散', body: '宗门【青云】已解散。', command: '/宗门列表' }
    ]) {
      const handler = onResponse(['message.create', 'private.message.create'], async () => {
        const [message] = useMessage();
        await message.send({ format: notificationNoticeData([{ type: 'Text', value: `【${row.title}】\r\n\r\n${row.body.replace(/\n/g, '\r\n')}` }], row.source) });
      });
      const result = await app.runHandler(handler, privateChat ? app.events.privateMessage({ platform: 'qq-bot' }) : app.events.groupMessage({ platform: 'qq-bot' }));
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1);
      const message = result.messages[0];
      assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
      assert.ok(message.text.includes(row.title));
      assert.equal(message.text.split(row.title).length, 2);
      assert.ok(message.commands.includes(row.command));
      assert.ok(!message.commands.includes('/通知设置'));
      assertSeparateActionLine(message.nodes);
      assert.ok(!message.commands.some(command => /^\/(回击|开始匹配)/.test(command)));
      const [quote] = quoteLines(message.nodes);
      const body = row.body.split('\n');
      if (row.source === 'team.match') body[0] = '状态：匹配超时';
      assert.deepEqual(quote.filter(node => node.type === 'MD.text').map(node => node.value).slice(0, body.length), body);
      assert.ok(quote.filter(node => node.type === 'MD.newline').length >= body.length - 1);
    }
  }
});

test('打劫记录明确进攻视角并分开损失与物品状态，只给允许的记录提供反击', async t => {
  const base = {
    id: 42, attackerUid: 2, attackerName: '青云', attackerDisplayName: '青云', isWin: true,
    stoneReward: 100, crystalReward: 2, droppedItemName: '灵剑', droppedItemQty: 1, targetShaQi: 0,
    isCounterAttack: false, isBounty: false, createdAt: '2026-10-21T00:00:00Z',
    typeText: '⚔️打劫', resultText: '✅成功', lossText: '损失：灵石-100、灵晶-2',
    dropText: '暂存：灵剑×1（已归对方，待交付）', canCounterAttack: false,
    counterStatusText: '反击未获胜，机会已使用', counterDeadline: '2026-10-21T01:00:00Z'
  };
  const records = [base, { ...base, id: 43, isWin: false, lossText: '', dropText: '', canCounterAttack: true, counterStatusText: '可免费反击一次' },
    { ...base, id: 44, isCounterAttack: true, canCounterAttack: false, counterDeadline: undefined, counterStatusText: undefined }];
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, { records, currentPage: 1, totalPages: 2, total: 6 }));
  const result = await app.runHandler(robberyRecords, app.events.privateMessage({ text: '/打劫记录', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].path, '/api/v2/robot/business/pvp.records');
  const message = result.messages[0];
  assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  const quotes = quoteLines(message.nodes);
  assert.equal(quotes.length, 3);
  const texts = quotes.map(quote => quote.filter(node => node.type === 'MD.text').map(node => node.value));
  assert.ok(texts[0].includes(' #42'));
  assert.ok(texts[0].includes(' · 进攻方'));
  assert.ok(texts[0].includes('时间：2026-10-21 08:00:00'));
  assert.ok(texts[0].includes('类型：⚔️打劫'));
  assert.ok(texts[0].includes('结果：获胜'));
  assert.ok(texts[0].includes('损失：灵石 -100 · 灵晶 -2'));
  assert.ok(texts[0].includes('物品：暂存：灵剑×1（已归对方，待交付）'));
  assert.ok(texts[0].includes('反击状态：反击未获胜，机会已使用'));
  assert.ok(texts[0].includes('反击截止：2026-10-21 09:00:00'));
  assert.ok(quotes[0].some(node => node.type === 'MD.bold' && node.value === '青云'));
  assert.ok(texts[1].includes('结果：未获胜'));
  assert.ok(texts[2].includes('结果：获胜'));
  assert.ok(message.commands.includes('/回击 43'));
  assert.ok(!message.commands.includes('/回击 42'));
  assert.ok(!message.commands.includes('/回击 44'));
  assert.ok(message.commands.includes('/争夺战报 42'));
  assert.ok(message.commands.includes('/打劫记录 2'));
});

test('原战报提供反击资格与规则说明，结束记录保留结算结果', async t => {
  const { app } = await gameFixture(t, request => {
    const { reportId } = request.body.arguments as { reportId: number };
    const canCounterAttack = reportId === 22033;

    return businessEnvelope(request.bid, {
      summary: {
        reportId, viewerRole: 'victim', opponentUid: 2, opponentName: '青云',
        createdAt: '2026-11-15T16:23:51Z', resultText: '对方普通打劫成功 · 被打修为 +40',
        moneyText: '灵石 -100（已即时结算，反击不退）', originalAssetText: '本次无暂存原物',
        counterStatusText: canCounterAttack ? '可免费反击一次' : '反击窗口已结束',
        counterDeadline: '2026-11-16T16:23:51Z', canCounterAttack
      },
      hasOrdinaryReplay: true,
      hasCounterReplay: false
    });
  });

  for (const reportId of [22033, 22035]) {
    const result = await app.runHandler(pkReport, app.events.privateMessage({ text: `/争夺战报 ${reportId}`, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    assert.match(message.text, /被打修为 \+40/);
    assert.match(message.text, /反击不退/);
    assert.equal(message.text.includes('修为按原战报的秘境基准结算'), reportId === 22033);
    assert.equal(message.commands.includes(`/回击 ${reportId}`), reportId === 22033);
  }
});

test('通知历史每条独立引用块，保留加粗标题、北京时间与原文', async t => {
  const items = [
    { id: 'pk:71:delivery:1', time: '2026-10-21T00:00:00Z', text: '【物品交付更新】\n\n普通打劫战报#42\n物品：待交付\n\n查看战报：/争夺战报 42', delivery: '已发送至私聊' },
    { id: 'two', time: '2026-10-20T00:00:00Z', text: '旧通知第一行\n旧通知第二行', delivery: '等待发送，内容可先查阅' }
  ];
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, request.path.endsWith('/notifications.history-delivered') ? { confirmed: true } : { items, page: 2, totalPages: 3, hasNext: true }));
  const result = await app.runHandler(notificationHistory, app.events.privateMessage({ text: '/我的通知 2', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].path, '/api/v2/robot/business/notifications.history');
  assert.equal(requests[1].path, '/api/v2/robot/business/notifications.history-delivered');
  assert.deepEqual(requests[1].body.arguments, { eventIds: ['pk:71:delivery:1', 'two'] });
  assert.notEqual(requests[0].idempotencyKey, requests[1].idempotencyKey);
  const message = result.messages[0];
  assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  const quotes = quoteLines(message.nodes);
  assert.equal(quotes.length, 2);
  assert.deepEqual(quotes.map(quote => quote.filter(node => node.type === 'MD.bold').map(node => node.value)), [['物品交付更新'], ['修仙 · 通知']]);
  assert.deepEqual(quotes.map(quote => quote.filter(node => node.type === 'MD.text' && node.value !== ' ').map(node => node.value)), [
    ['时间：2026-10-21 08:00:00', '', '普通打劫战报#42', '物品：待交付', ''],
    ['时间：2026-10-20 08:00:00', '', '旧通知第一行', '旧通知第二行']
  ]);
  assert.ok(message.commands.includes('/争夺战报 42'));
  assert.match(inspectMessage(message.nodes).text, /第2\/3页/);
  assert.doesNotMatch(inspectMessage(message.nodes).text, /返回主页/);
  assert.ok(message.commands.includes('/我的资料'));
  assert.ok(message.commands.includes('/我的通知 2'));
  assert.ok(message.commands.includes('/通知设置'));
  assert.deepEqual(message.commands.slice(-10), ['/我的通知 1', '/我的通知 3', '/我的通知 2', '/通知设置', '/我的资料', ...globalNavigationCommands]);
  assert.ok(message.commands.includes('/我的通知 1'));
  assert.ok(message.commands.includes('/我的通知 3'));
});

test('通知历史空页与读取失败区分，刷新和重试保留当前页', async t => {
  let failed = false;
  const { app, requests } = await gameFixture(t, request => {
    if (failed) return businessEnvelope(request.bid, undefined, [{ title: '内部标题占位词', heading: '', text: '内部异常占位词', advice: [], buttons: [] }]);
    return businessEnvelope(request.bid, { items: [], page: 2, totalPages: 3, hasNext: true });
  });
  for (const state of [false, true]) {
    failed = state;
    const result = await app.runHandler(notificationHistory, app.events.privateMessage({ text: '/通知记录 2', platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, state ? /状态：通知记录暂时无法加载/ : /状态：本页暂无通知/);
    assert.doesNotMatch(view.text, /内部.*占位词/);
    assert.match(view.text, state ? /重试/ : /刷新/);
    assert.deepEqual(view.commands, [...(state
      ? ['/我的通知 2', '/通知设置', '/我的资料']
      : ['/我的通知 1', '/我的通知 3', '/我的通知 2', '/通知设置', '/我的资料']), ...globalNavigationCommands]);
  }
  assert.equal(requests.length, 2);
  assert.ok(requests.every(request => request.path.endsWith('/notifications.history')));
});

test('通知历史发送失败不能确认送达，正常刷新使用服务端实际页码', async t => {
  const items = [{ id: 'history-test', time: '2026-10-21T00:00:00Z', text: '【闭关结束】\n\n修为已结算', delivery: '等待发送' }];
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, { items, page: 2, totalPages: 2, hasNext: false }));
  app.actions.on('message.send', () => [createResult(ResultCode.Fail, '发送失败', null)]);
  const result = await app.runHandler(notificationHistory, app.events.groupMessage({ text: '/我的通知 99', platform: 'qq-bot' }));
  assert.equal(requests.length, 1);
  assert.ok(requests[0].path.endsWith('/notifications.history'));
  assert.equal(result.messages.length, 1);
  const view = inspectMessage(result.messages[0].nodes);
  assert.ok(view.commands.includes('/我的通知 2'));
  assert.ok(!view.commands.includes('/我的通知 99'));
});

test('新旧鱼讯历史保留原战报入口，正文去掉裸命令', async t => {
  const legacy = 'fc_' + '3'.repeat(32);
  const time = '2026-11-05T00:00:00Z';
  const history = JSON.parse(readFileSync(new URL('../fixtures/fishing-notification-wire-actual.json', import.meta.url), 'utf8')).history;
  const original = history.items.filter((item: { fishingCastId?: string }) => item.fishingCastId);
  assert.equal(original.length, 2);
  const items = [
    ...original,
    { id: 'fishing.result:' + legacy + ':1', time, delivery: '已发送至订阅群', text: '洞府垂钓 · 稀有鱼渔讯\n\n鱼种：寒玉鲈\n结果：战胜，已获得\n\n查看战报：/垂钓 战报 ' + legacy }
  ];
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, { items, page: 1, hasNext: false }));
  const result = await app.runHandler(notificationHistory, app.events.privateMessage({ text: '/我的通知', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(result.messages.length, 1);
  const message = result.messages[0];
  const view = inspectMessage(message.nodes);
  assert.ok(view.text.includes('稀有鱼渔讯') && view.text.includes('鱼王渔讯'));
  assert.ok(!view.text.includes('/垂钓 战报') && !view.text.includes('查看战报：'));
  assert.deepEqual(view.commands.filter(command => command.startsWith('/垂钓 战报 ')), [...original.map((item: { fishingCastId: string }) => `/垂钓 战报 ${item.fishingCastId}`), `/垂钓 战报 ${legacy}`]);
  for (const quote of quoteLines(message.nodes)) {
    const button = quote.find(node => node.type === 'MD.button') as { options?: Record<string, unknown> } | undefined;
    assert.equal(button?.options?.autoEnter, false);
    assert.ok(!Object.hasOwn(button?.options ?? {}, 'show'));
  }
});

test('奇遇历史只为结构化原事件编号提供手动入口', async t => {
  const bossID = 'fb_' + '4'.repeat(32);
  const text = '【洞府垂钓 · 垂钓奇遇】\n\n水域异动，上古龙鲤现身！';
  const time = '2026-11-06T00:00:00Z';
  const items = [
    { id: 'encounter', text, time, delivery: '已发送至订阅群', fishingBossEventId: bossID },
    { id: 'malformed', text, time, delivery: '历史记录', fishingBossEventId: bossID.slice(0, -1) },
    { id: 'plain', text: text + '\n/垂钓 奇遇 ' + bossID, time, delivery: '历史记录' }
  ];
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, { items, page: 1, hasNext: false }));
  const result = await app.runHandler(notificationHistory, app.events.privateMessage({ text: '/我的通知', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  const message = result.messages[0];
  const command = '/垂钓 奇遇 ' + bossID;
  assert.deepEqual(message.commands.filter(value => value.startsWith('/垂钓 奇遇 ')), [command]);
  const button = quoteLines(message.nodes)[0].find(node => node.type === 'MD.button') as { options?: Record<string, unknown> } | undefined;
  assert.equal(button?.options?.autoEnter, false);
  assert.ok(!Object.hasOwn(button?.options ?? {}, 'show'));
});


test('私聊飞信保留原始正文和回复，不再构造管理员订阅告警', async t => {
  const app = createTestApp();
  t.after(() => app.dispose());
  const handler = onResponse('private.message.create', async () => {
    const [message] = useMessage();
    const data = flyMailNoticeData({ scope: 'guild', messageId: 1, conversationId: 41, senderUid: 2, contentReviewed: true, senderNameReviewed: true,
      senderName: '道友', content: '秘密正文，原样展示。\n第二行。', createdAt: '2026-10-20T09:00:00+08:00' }, 1);
    assert.ok(data);
    await message.send({ format: data });
  });
  const result = await app.runHandler(handler, app.events.privateMessage({ platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  const message = result.messages[0];
  assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  const [quote] = quoteLines(message.nodes);
  assert.ok(quote.some(node => node.type === 'MD.text' && node.value === '秘密正文，原样展示。\n第二行。'));
  assert.ok(message.commands.includes('/发宗门飞信 '));
  assert.doesNotMatch(message.text, /订阅群|未确认送达/);
});

test('旧飞信通知历史只显示固定提示和查看入口', async t => {
  const items = [{
    id: 'flymail.message:1:received:2', time: '2026-11-10T00:00:00Z', delivery: '历史记录',
    text: '【回显标题占位词】\n\n回显正文占位词'
  }];
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, { items, page: 1, hasNext: false }));
  const result = await app.runHandler(notificationHistory, app.events.privateMessage({ text: '/我的通知', platform: 'qq-bot' }));
  const message = result.messages[0];
  assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(message.nodes);
  assert.match(view.text, /旧飞信记录.*正文暂不可展示/s);
  assert.doesNotMatch(view.text, /回显标题占位词|回显正文占位词/);
  assert.ok(view.commands.includes('/飞信'));
});
