import '../helpers/close-config.mjs';
import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger, useMessage } from 'alemonjs';
import { createTestApp, inspectMessage } from 'alemonjs/testing';
import { flyMailNoticeData, flyMailTime } from '../../src/utils/flyMailPresentation';
import { parseFlyMailSendCommand } from '../../src/utils/flyMailCommand';
import historyHandler from '../../src/response/notification/history/res';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });
const notice = { contentReviewed: true, senderNameReviewed: true, messageId: 3, conversationId: 41, scope: 'friend', senderUid: 5, senderName: '清霜', content: '秘境见', createdAt: '2026-10-20T09:00:00+08:00' };

test('收到飞信按各自范围回复，按钮在正文后且仅预填，旧载荷不猜目标', async t => {
  const app = createTestApp(); t.after(() => app.dispose());
  for (const [scope, command] of [['friend', '/发飞信 5 [会话:41] '], ['companion', '/发道侣飞信 '], ['guild', '/发宗门飞信 '], ['master', '/发师门飞信 '], ['team', '/发队伍飞信 ']]) {
    const result = await app.runHandler(async () => {
      const data = flyMailNoticeData({ ...notice, scope }, 1); assert.ok(data);
      const [message] = useMessage(); await message.send(data);
    }, app.events.privateMessage({ platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(view.commands.includes(command));
    const quotes = result.messages[0].nodes.flatMap(node => node.type === 'Markdown' ? node.value.filter(child => child.type === 'MD.blockquote') : []);
    assert.equal(quotes.length, 1);
    const quote = quotes[0];
    assert.ok(Array.isArray(quote.value));
    const text = inspectMessage([{ type: 'Markdown', value: quote.value }]);
    assert.ok(text.text.indexOf('秘境见') < text.text.indexOf('回复'));
    assert.ok(quote.value.some(node => node.type === 'MD.button' && !node.options?.autoEnter));
  }
  const legacy = flyMailNoticeData({ messageId: 1, conversationId: 41 }, 1);
  assert.ok(legacy);
  assert.match(inspectMessage(legacy).text, /旧飞信记录/);
  assert.deepEqual(inspectMessage(legacy).commands, ['/飞信']);
  assert.equal(flyMailNoticeData({ ...notice, senderUid: 1 }, 1), undefined);
});

test('通知历史飞信保留正文和回复，隐藏投递状态，旧通知仍展示原文', async t => {
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, { page: 1, hasNext: false, items: [
    { id: 'mail', time: notice.createdAt, text: '旧文本', delivery: '已保存在此处', flymail: notice },
    { id: 'legacy', time: notice.createdAt, text: '旧通知正文', delivery: '历史记录' }
  ] }));
  const result = await app.runHandler(historyHandler, app.events.privateMessage({ text: '/我的通知', platform: 'qq-bot' }));
  assert.equal(result.messages.length, 1);
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(result.messages[0].nodes);
  assert.match(view.text, /时间：2026-10-20 09:00:00[\s\S]*发件人：清霜/);
  assert.match(view.text, /秘境见/);
  assert.doesNotMatch(view.text, /已保存在此处|历史记录/);
  assert.match(view.text, /旧通知正文/);
  assert.ok(view.commands.includes('/发飞信 5 [会话:41] '));
  assert.ok(view.commands.includes('/飞信 会话 41'));
});

test('草稿会话标记和游戏时区日期不丢失', () => {
  assert.equal(parseFlyMailSendCommand('/发宗门飞信 [会话:41] 明晚见')?.originConversationId, 41);
  assert.equal(parseFlyMailSendCommand('/发宗门飞信 [会话:41] 明晚见')?.content, '明晚见');
  assert.equal(parseFlyMailSendCommand('/发宗门飞信 普通内容')?.originConversationId, undefined);
  assert.equal(flyMailTime('2026-10-20T01:00:00Z', '2026-10-20T13:00:00+08:00'), '09:00');
  assert.equal(flyMailTime('2026-10-19T09:00:00+08:00', '2026-10-20'), '10-19 09:00');
  assert.equal(flyMailTime('2025-10-19T09:00:00+08:00', '2026-10-20'), '2025-10-19 09:00');
});

test('群内通知历史隐藏飞信正文与旧管理员告警，不提供会话或回复按钮',async t=>{
 const {app}=await gameFixture(t,r=>businessEnvelope(r.bid,{page:1,hasNext:false,items:[
 {id:'flymail.message:3:received:1',time:notice.createdAt,text:'秘密旧正文',delivery:'已保存',flymail:notice},
 {id:'flymail.subscription.required:4',time:notice.createdAt,text:'秘密管理员正文',delivery:'已保存'}]}));
 const result=await app.runHandler(historyHandler,app.events.groupMessage({text:'/我的通知',platform:'qq-bot'}));
 assert.deepEqual(result.errors,[]);assert.equal(result.messages.length,1);
 const view=inspectMessage(result.messages[0].nodes);assert.doesNotMatch(view.text,/秘密|清霜|秘境见|09:00/);
 assert.match(view.text,/飞信提醒.*私聊机器人/s);
 assert.ok(!view.commands.some(c=>c.startsWith('/飞信')||c.startsWith('/发')));
});

test('旧管理员告警在管理员私聊历史中也不再展开他人的通话',async t=>{
 const {app}=await gameFixture(t,r=>businessEnvelope(r.bid,{page:1,hasNext:false,items:[{id:'flymail.subscription.required:9',time:notice.createdAt,text:'秘密转发正文',delivery:'已保存',flymail:notice}]}));
 const result=await app.runHandler(historyHandler,app.events.privateMessage({text:'/我的通知',platform:'qq-bot'}));
 assert.deepEqual(result.errors,[]);assert.equal(result.messages.length,1);
 const view=inspectMessage(result.messages[0].nodes);assert.match(view.text,/已停用/);assert.doesNotMatch(view.text,/秘密|清霜|秘境见/);assert.ok(!view.commands.some(c=>c.startsWith('/发')||c.startsWith('/飞信')));
});

test('缺少审核标记的结构化旧通知只显示固定提示，保留查看会话入口', async t => {
  const legacy = { ...notice, contentReviewed: undefined, senderName: '旧名称占位词', content: '旧正文占位词' };
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, { page: 1, hasNext: false, items: [
    { id: 'flymail.message:3:received:1', time: notice.createdAt, text: legacy.content, delivery: '历史记录', flymail: legacy }
  ] }));
  const event = app.events.privateMessage({ text: '/我的通知', platform: 'qq-bot' });
  const history = await app.runHandler(historyHandler, event);
  const push = await app.runHandler(async () => {
    const data = flyMailNoticeData(legacy, 1);
    assert.ok(data);
    const [message] = useMessage();
    await message.send(data);
  }, event);
  for (const result of [history, push]) {
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(message.nodes);
    assert.match(view.text, /旧飞信记录.*正文暂不可展示/s);
    assert.doesNotMatch(view.text, /旧名称占位词|旧正文占位词/);
    assert.deepEqual(view.commands.filter(command => command.startsWith('/飞信') || command.startsWith('/发')), ['/飞信 会话 41']);
  }
});

test('飞信正文已审核时仍独立检查通知中的发件人名称', async t => {
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, { page: 1, hasNext: false, items: [
    { id: 'flymail.message:3:received:1', time: notice.createdAt, text: '', delivery: '历史记录',
      flymail: { ...notice, senderNameReviewed: undefined, senderName: '旧道号占位词' } }
  ] }));
  const result = await app.runHandler(historyHandler, app.events.privateMessage({ text: '/我的通知', platform: 'qq-bot' }));
  const sent = result.messages[0];
  assert.equal(result.actions[sent.actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(sent.nodes);
  assert.match(view.text, /道友（UID 5）/);
  assert.match(view.text, /秘境见/);
  assert.doesNotMatch(view.text, /旧道号占位词/);
});
