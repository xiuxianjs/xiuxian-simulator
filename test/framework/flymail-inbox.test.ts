import muteHandler from '../../src/response/flyMail/mute/res';
import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import handler from '../../src/response/flyMail/home/res';
import { parseFlyMailHomeCommand } from '../../src/utils/flyMailCommand';
import { parseRobotFriendInbox } from '../../src/api/bot/fly-mail-queries';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });

const base = { namesReviewed: true, scope: 'friend', page: 1, total: 0, totalPage: 1, access: { allowed: true, realmName: '炼气五层', realmLevel: 5 }, muteList: [], list: [] };
const summary = (id: number) => ({ id, targetUid: id + 100, targetName: `道友${id}`, title: id === 41 ? "道友41（MID QX000888）" : `道友${id}（UID ${id + 100}）`, previewReviewed: true, preview: `会话${id}最新摘要`, lastMessageAt: '2026-10-20T09:00:00+08:00' });
const inbox = (page = 1) => ({ ...base, page, total: 6, totalPage: 2, view: 'conversations', conversation: null, conversations: (page === 1 ? [41, 42, 43, 44, 45] : [46]).map(summary) });
const message = (id: number, scope = 'friend') => ({ kind: 'message', contentReviewed: true, id, scope, senderUid: id % 2 ? 141 : 1, senderName: id % 2 ? '道友41' : '我', content: `会话41记录${id}`, createdAt: '2026-10-20T09:00:00+08:00', conversationId: 41, title: '' });
const thread = (page = 1) => ({ ...base, page, total: 6, totalPage: 2, view: 'messages', conversation: { id: 41, targetUid: 141, targetName: '道友41', title: '道友41（MID QX000888）' }, conversations: [], list: (page === 1 ? [6, 5, 4, 3, 2] : [1]).map(id => message(id)) });

for (const privateChat of [true]) {
  test(`好友先列会话，打开后显示独立历史并保留会话分页（${privateChat ? '私聊' : '群聊'}）`, async t => {
    const { app, requests } = await gameFixture(t, r => {
      const args = r.body.arguments as Record<string, unknown>;
      return businessEnvelope(r.bid, args.view === 'messages' ? thread(Number(args.page)) : inbox(Number(args.page)));
    });
    const event = (text: string) => privateChat ? app.events.privateMessage({ text, platform: 'qq-bot' }) : app.events.groupMessage({ text, platform: 'qq-bot' });
    const first = await app.runHandler(handler, event('/飞信 查看'));
    assert.equal(first.messages.length, 1);
    assert.equal(first.actions[first.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(first.messages[0].nodes);
    assert.deepEqual(requests[0].body.arguments, { scope: 'friend', page: '1', view: 'conversations' });
    assert.match(view.text, /道友41（MID QX000888）/);
    assert.match(view.text, /道友42（UID 142）/);
    assert.match(view.text, /会话41最新摘要/);
    assert.doesNotMatch(view.text, /会话41记录/);
    assert.ok(view.commands.includes('/飞信 2'));
    const open = view.commands.find(c => c === '/飞信 会话 41'); assert.ok(open);
    assert.equal(view.commands.filter(c => c.startsWith('/飞信 会话 ')).length, 5);
    const detail = await app.runHandler(handler, event(open));
    assert.equal(detail.messages.length, 1);
    assert.equal(detail.actions[detail.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    assert.deepEqual(requests[1].body.arguments, { scope: 'friend', page: '1', view: 'messages', conversationId: '41' });
    const history = inspectMessage(detail.messages[0].nodes);
    assert.match(history.text, /道友41（MID QX000888）/);
    assert.match(history.text, /会话41记录6/);
    assert.doesNotMatch(history.text, /会话42|最新摘要/);
    assert.ok(history.commands.includes('/飞信'));
    assert.ok(history.commands.includes('/我的通知'));
    assert.ok(history.commands.includes('/发飞信 141 [会话:41] '));
    assert.ok(!history.commands.some(command => command.startsWith('/发飞信 1 ')));
    assert.match(history.text, /我 · 发出/);
    assert.match(history.text, /道友41 · 收到/);
    const next = history.commands.find(c => c === '/飞信 会话 41 2'); assert.ok(next);
    const older = await app.runHandler(handler, event(next));
    assert.equal(older.messages.length, 1);
    assert.equal(older.actions[older.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    assert.deepEqual(requests[2].body.arguments, { scope: 'friend', page: '2', view: 'messages', conversationId: '41' });
    assert.match(inspectMessage(older.messages[0].nodes).text, /会话41记录1/);
    assert.equal(requests.length, 3);
  });
}

test('师门、宗门、道侣、队伍直接显示消息列表，不经过好友会话视图', async t => {
  const { app, requests } = await gameFixture(t, r => {
    const args = r.body.arguments as Record<string, unknown>;
    return businessEnvelope(r.bid, { ...base, scope: args.scope, total: 1, list: [message(1, String(args.scope))] });
  });
  for (const [label, scope] of [['师门', 'master'], ['宗门', 'guild'], ['道侣', 'companion'], ['队伍', 'team']]) {
    const result = await app.runHandler(handler, app.events.privateMessage({ text: `/飞信 ${label}`, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, /会话41记录1/);
    assert.ok(!view.commands.some(c => c.startsWith('/飞信 会话 ')));
    assert.ok(view.commands.includes(`/发${label}飞信 `));
    assert.deepEqual(requests.at(-1)?.body.arguments, { scope, page: '1' });
  }
  assert.equal(requests.length, 4);
});

test('好友空会话与会话内空记录分别展示，错误会话响应不泄露内容', async t => {
  let invalid = false;
  const { app } = await gameFixture(t, r => {
    const args = r.body.arguments as Record<string, unknown>;
    return businessEnvelope(r.bid, args.view === 'conversations'
      ? { ...inbox(), conversations: [], total: 0, totalPage: 1 }
      : { ...thread(), total: invalid ? 1 : 0, totalPage: 1, list: invalid ? [{ ...message(1), conversationId: 99, content: '不应泄露的记录' }] : [] });
  });
  for (const [command, expected] of [['/飞信', /暂无会话/], ['/飞信 会话 41', /暂无消息记录/], ['/飞信 会话 41', /飞信暂不可用/]] as const) {
    const result = await app.runHandler(handler, app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, expected); assert.doesNotMatch(view.text, /不应泄露/);
    if (command.includes('会话')) invalid = true;
  }
});

test('会话解析校验安全编号、所选会话与响应视图', () => {
  assert.deepEqual(parseFlyMailHomeCommand('/飞信 查看'), { scope: 'friend', page: 1 });
  assert.deepEqual(parseFlyMailHomeCommand('/飞信 会话 41 2'), { scope: 'friend', conversationId: 41, page: 2 });
  assert.equal(parseFlyMailHomeCommand('/飞信 会话 0'), null);
  assert.equal(parseFlyMailHomeCommand('/飞信 会话 9007199254740992'), null);
  assert.throws(() => parseRobotFriendInbox({ ...inbox(), view: 'messages' }), /不完整/);
  assert.throws(() => parseRobotFriendInbox(thread(), 42), /不完整/);
});

test('五个飞信页签两行显示，翻页、刷新和返回各占一行', async t => {
  const { app, requests } = await gameFixture(t, r => {
    const args = r.body.arguments as { scope: string };
    const page = { page: 2, total: 11, totalPage: 3 };
    return businessEnvelope(r.bid, args.scope === 'friend' ? { ...inbox(2), ...page } : { ...base, ...page, scope: args.scope });
  });
  const tabs = ['好友', '师门', '宗门', '道侣', '队伍'];
  for (const [index, tab] of tabs.entries()) {
    const path = index === 0 ? '/飞信' : `/飞信 ${tab}`;
    const result = await app.runHandler(handler, app.events.privateMessage({ text: path + ' 9', platform: 'qq-bot' }));
    const markdown = result.messages[0].nodes.find(node => node.type === 'Markdown');
    assert.ok(markdown && Array.isArray(markdown.value));
    const rows: string[][] = [[]];
    for (const node of markdown.value) {
      if (node.type === 'MD.newline') rows.push([]);
      if (node.type === 'MD.button') rows.at(-1)?.push(String(node.value));
    }
    const group = rows.filter(row => row.length > 0);
    const labels = tabs.map(label => label === tab ? `‹▸${label}›` : `‹${label}›`);
    assert.deepEqual(group.slice(0, 2), [labels.slice(0, 3), labels.slice(3)]);
    assert.deepEqual(group.slice(-3), [['‹上一页›', '‹下一页›'], ['‹刷新›'], ['‹返回飞信›']]);
    const controls = markdown.value.filter(node => node.type === 'MD.button').slice(-4);
    assert.deepEqual(controls.map(node => node.options?.data), [path + ' 1', path + ' 3', path + ' 2', '/飞信']);
    assert.equal((requests.at(-1)?.body.arguments as { page: string }).page, '9');
  }
});

test('飞信读取失败保留所选会话及页码，境界入口在提示内', async t => {
  const reason = '炼气三层及以上方可开启该功能，当前境界：炼气二层';
  let locked = false;
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, undefined, [{
    title: '', heading: '', text: locked ? reason : '飞信暂不可用', advice: [], buttons: []
  }]));
  for (const command of ['/飞信 会话 41 2', '/飞信 队伍 3']) {
    locked = command.includes('队伍');
    const result = await app.runHandler(handler, app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    const markdown = result.messages[0].nodes.find(node => node.type === 'Markdown');
    assert.ok(markdown && Array.isArray(markdown.value));
    const quote = markdown.value.find(node => node.type === 'MD.blockquote');
    assert.ok(quote?.type === 'MD.blockquote' && Array.isArray(quote.value));
    assert.equal(quote.value.some(node => node.type === 'MD.button' && node.options?.data === '/我的境界'), locked);
    const footer = markdown.value.filter(node => node.type === 'MD.button').slice(-2);
    assert.deepEqual(footer.map(node => [node.value, node.options?.data]), [['‹重试›', command], [locked ? '‹返回飞信›' : '‹返回会话列表›', '/飞信']]);
    assert.equal(requests.at(-1)?.body.messageText, command);
  }
});

 test('群内查看飞信不查询历史、不显示会话或正文',async t=>{
 const {app,requests}=await gameFixture(t,()=>{throw new Error('must not query');});
 const result=await app.runHandler(handler,app.events.groupMessage({text:'/飞信 会话 41',platform:'qq-bot'}));
 assert.deepEqual(result.errors,[]);assert.equal(requests.length,0);assert.equal(result.messages.length,1);
 const view=inspectMessage(result.messages[0].nodes);assert.match(view.text,/私聊机器人/);assert.deepEqual(view.commands,[]);
 });

test('群内屏蔽设置不查询或展示飞信联系人',async t=>{
 const {app,requests}=await gameFixture(t,()=>{throw new Error('must not query');});
 for (const text of ['/飞信禁言 141', '/飞信解除 141']) {
   const result=await app.runHandler(muteHandler,app.events.groupMessage({text,platform:'qq-bot'}));
   assert.deepEqual(result.errors,[]);assert.equal(requests.length,0);assert.equal(result.messages.length,1);
   const view=inspectMessage(result.messages[0].nodes);assert.match(view.text,/私聊机器人/);assert.doesNotMatch(view.text,/141/);assert.deepEqual(view.commands,[]);
 }
});

test('旧飞信会话预览和详情隐藏无审核标记的正文', async t => {
  const { app } = await gameFixture(t, r => {
    const args = r.body.arguments as Record<string, unknown>;
    if (args.view === 'messages') {
      return businessEnvelope(r.bid, { ...thread(), list: [{ ...message(2), contentReviewed: undefined, content: '旧正文占位词' }] });
    }
    return businessEnvelope(r.bid, { ...inbox(), conversations: [{ ...summary(41), previewReviewed: undefined, preview: '旧预览占位词' }] });
  });
  for (const command of ['/飞信', '/飞信 会话 41']) {
    const result = await app.runHandler(handler, app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    const sent = result.messages[0];
    assert.equal(result.actions[sent.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(sent.nodes);
    assert.match(view.text, /正文暂不可展示/);
    assert.doesNotMatch(view.text, /旧正文占位词|旧预览占位词/);
    assert.ok(view.commands.includes(command === '/飞信' ? '/飞信 会话 41' : '/飞信'));
  }
});

test('旧好友会话回执只用已校验编号展示联系人', async t => {
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, {
    ...inbox(), namesReviewed: undefined, conversations: [{ ...summary(41), targetName: '旧道号占位词', title: '旧标题占位词' }]
  }));
  const result = await app.runHandler(handler, app.events.privateMessage({ text: '/飞信', platform: 'qq-bot' }));
  const sent = result.messages[0];
  assert.equal(result.actions[sent.actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(sent.nodes);
  assert.match(view.text, /道友（UID 141）/);
  assert.doesNotMatch(view.text, /旧道号占位词|旧标题占位词/);
  assert.ok(view.commands.includes('/飞信 会话 41'));
});

test('飞信屏蔽回执不展示旧道号、自由文本或服务器按钮', async t => {
  const { app } = await gameFixture(t, r => {
    const args = r.body.arguments as Record<string, unknown>;
    return args.targetUid === '141'
      ? businessEnvelope(r.bid, { outcome: 'updated', targetName: '旧道号占位词', realmName: null })
      : businessEnvelope(r.bid, undefined, [{
        title: '旧标题占位词', heading: '', text: '旧失败占位词', advice: [],
        buttons: [{ label: '旧标签占位词', command: '/飞信解除 旧指令占位词' }]
      }]);
  });

  for (const [command, pattern, buttons] of [
    ['/飞信禁言 141', /状态：已屏蔽该玩家的飞信/, ['/飞信解除 141', '/飞信 屏蔽名单', '/飞信']],
    ['/飞信解除 141', /状态：已解除对该玩家的飞信屏蔽/, ['/飞信 屏蔽名单', '/飞信']],
    ['/飞信禁言 142', /飞信屏蔽操作未完成/, ['/飞信']]
  ] as const) {
    const result = await app.runHandler(muteHandler, app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    const sent = result.messages[0];
    assert.equal(result.actions[sent.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(sent.nodes);
    assert.match(view.text, pattern);
    assert.doesNotMatch(view.text, /占位词/);
    assert.ok(view.commands.every(command => !command.includes('占位词')));
    assert.deepEqual(view.commands.filter(command => command.startsWith('/飞信')), buttons);
    const markdown = sent.nodes.find(node => node.type === 'Markdown');
    assert.ok(markdown?.type === 'Markdown' && Array.isArray(markdown.value));
    const quote = markdown.value.find(node => node.type === 'MD.blockquote');
    assert.ok(quote?.type === 'MD.blockquote' && Array.isArray(quote.value));
    assert.equal(quote.value.some(node => node.type === 'MD.button' && node.options?.data === '/飞信解除 141'), command === '/飞信禁言 141');
    assert.ok(markdown.value.some(node => node.type === 'MD.button' && node.value === '‹返回飞信›' && node.options?.data === '/飞信'));
  }
});

test('屏蔽和解除的写入结果待核对时可查看名单或返回飞信', async t => {
  const { app, requests } = await gameFixture(t, () => { throw new Error('私有异常占位词'); });
  for (const [text, operation, state] of [
    ['/飞信禁言 141', 'flymail.mute', '屏蔽结果待核对'],
    ['/飞信解除 141', 'flymail.unmute', '解除屏蔽结果待核对']
  ] as const) {
    const result = await app.runHandler(muteHandler, app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(view.text.includes('状态：' + state));
    assert.match(view.text, /对象：道友 #141/);
    assert.doesNotMatch(view.text, /已屏蔽|已解除|私有异常占位词/);
    assert.deepEqual(view.commands, ['/飞信 屏蔽名单', '/飞信', ...globalNavigationCommands]);
    assert.ok(requests.at(-1)?.path.endsWith('/' + operation));
    assert.deepEqual(requests.at(-1)?.body.arguments, { targetUid: '141', targetBid: null });
  }
  assert.equal(requests.length, 2);
});

test('从飞信主页打开屏蔽名单，分页并用原指令逐条解除', async t => {
  let ids = [146, 143, 145, 141, 144, 142];
  const { app, requests } = await gameFixture(t, request => {
    const args = request.body.arguments as Record<string, unknown>;
    if (request.path.endsWith('/flymail.unmute')) {
      ids = ids.filter(id => id !== Number(args.targetUid));
      return businessEnvelope(request.bid, { outcome: 'updated', targetName: '旧名字占位词', realmName: null });
    }
    if (args.view === 'conversations') return businessEnvelope(request.bid, inbox());
    assert.deepEqual(args, { scope: 'friend', page: '1' });
    return businessEnvelope(request.bid, { ...base, muteList: ids.map(uid => ({ uid, name: '旧名字占位词' })), list: [message(1)] });
  });
  const open = async (text: string, response = handler) => {
    const result = await app.runHandler(response, app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    return inspectMessage(result.messages[0].nodes);
  };
  const home = await open('/飞信');
  assert.ok(home.commands.includes('/飞信 屏蔽名单'));
  const first = await open('/飞信 屏蔽名单');
  assert.match(first.text, /第1\/2页/);
  assert.doesNotMatch(first.text, /旧名字占位词|会话41记录1/);
  assert.deepEqual(first.commands.slice(0, 5), [141, 142, 143, 144, 145].map(id => '/飞信解除 ' + id));
  const second = await open('/飞信 屏蔽名单 2');
  assert.deepEqual(second.commands, ['/飞信解除 146', '/飞信 屏蔽名单 1', '/飞信', ...globalNavigationCommands]);
  const receipt = await open(second.commands[0], muteHandler);
  assert.ok(receipt.commands.includes('/飞信 屏蔽名单'));
  assert.deepEqual(requests.at(-1)?.body.arguments, { targetUid: '146', targetBid: null });
  const updated = await open('/飞信 屏蔽名单 2');
  assert.doesNotMatch(updated.text, /#146/);
  assert.ok(!updated.commands.includes('/飞信解除 146'));
  ids = [];
  assert.match((await open('/飞信 屏蔽名单')).text, /当前没有屏蔽/);

  const count = requests.length;
  const group = await app.runHandler(handler, app.events.groupMessage({ text: '/飞信 屏蔽名单', platform: 'qq-bot' }));
  assert.equal(requests.length, count);
  const groupView = inspectMessage(group.messages[0].nodes);
  assert.match(groupView.text, /私聊机器人/);
  assert.deepEqual(groupView.commands, []);
});

test('屏蔽名单加载失败保留重试与返回，避免显示成空名单', async t => {
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, { ...base, muteList: [{ uid: 0, name: '占位词' }] }));
  const result = await app.runHandler(handler, app.events.privateMessage({ text: '/飞信 屏蔽名单 2', platform: 'qq-bot' }));
  const view = inspectMessage(result.messages[0].nodes);
  assert.match(view.text, /屏蔽名单暂时无法读取/);
  assert.doesNotMatch(view.text, /当前没有屏蔽|占位词/);
  assert.deepEqual(view.commands, ['/飞信 屏蔽名单 2', '/飞信', ...globalNavigationCommands]);
});

test('飞信查看拒绝使用固定提示和当前会话刷新按钮', async t => {
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, undefined, [{
    title: '旧标题占位词', heading: '', text: '会话不存在：旧正文占位词', advice: [],
    buttons: [{ label: '旧按钮占位词', command: '/飞信 旧参数占位词' }]
  }]));
  const result = await app.runHandler(handler, app.events.privateMessage({ text: '/飞信 会话 41', platform: 'qq-bot' }));
  const sent = result.messages[0];
  assert.equal(result.actions[sent.actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(sent.nodes);
  assert.match(view.text, /飞信暂不可用，请稍后刷新/);
  assert.doesNotMatch(view.text, /占位词/);
  assert.ok(view.commands.includes('/飞信 会话 41 1'));
});

test('旧 HTTP 错误也走飞信回执过滤', async t => {
  const { app } = await gameFixture(t, () => ({ code: 'INVALID_ARGUMENT', message: '会话不存在：旧 HTTP 占位词' }), 400);
  const result = await app.runHandler(handler, app.events.privateMessage({ text: '/飞信 会话 41', platform: 'qq-bot' }));
  const sent = result.messages[0];
  assert.equal(result.actions[sent.actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(sent.nodes);
  assert.match(view.text, /飞信暂不可用，请稍后刷新/);
  assert.doesNotMatch(view.text, /旧 HTTP 占位词/);
  assert.ok(view.commands.includes('/飞信 会话 41 1'));
});
