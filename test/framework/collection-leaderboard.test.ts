import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { logger, ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import menu from '../../src/response/leaderboard/res';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

for (const [title, operation, home, score] of [
  ['锻造师榜', 'leaderboard.forge', '/我的锻造', '锻造 5 级'],
  ['宝录收藏榜', 'leaderboard.baolu', '/天师宝录', '已解锁 20 项'],
  ['灵植师榜', 'leaderboard.herbalist', '/灵药师', '灵植 5 级'],
  ['同届新秀榜', 'leaderboard.newcomers', '/查看主线', '20 星'],
  ['灵脉宗门榜', 'leaderboard.spirit-war', '/灵脉攻防战列表 1', '20 分'],
  ['宗门主线榜', 'leaderboard.guild-story', '/宗门主线', '75%'],
  ['竞技周榜', 'leaderboard.spar', '/登天梯', '独立胜场 20'],
  ['珍宝楼商誉榜', 'leaderboard.merchants', '/珍宝楼', '20 位独立买家']
]) {
  test(`${title} renders bounded pagination and a personal rank outside the top 50`, async t => {
    const guild = title === '宗门主线榜' || title === '灵脉宗门榜';
    const logged = t.mock.method(logger, "error", () => {});
    const { app, requests } = await gameFixture(t, request =>
      businessEnvelope(request.bid, {
        page: guild ? 10 : 5,
        totalPages: guild ? 10 : 5,
        total: 50,
        ...(operation === 'leaderboard.spirit-war' ? { scope: '战场 2', battlefield: 2 } : {}),
        items: [{ rank: guild ? 46 : 41, playerId: 101, name: '青崖', level: 5, exp: 820, unlocked: 20, score: 20, progress: 7500 }],
        self: { rank: 66, playerId: 1, name: '本人', level: 3, exp: 240, unlocked: 8 }
      })
    );
    const router = app.run(createGameRouter);
    await app.mount({ responseRouter: router.router });
    const result = await app.dispatch(app.events.groupMessage({ text: `/${title} 99999${operation === 'leaderboard.spirit-war' ? ' 2' : ''}`, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(requests.length, 1, String(logged.mock.calls[0]?.arguments[1]));
    assert.ok(requests[0].path.endsWith('/' + operation));
    assert.deepEqual(requests[0].body.arguments, operation === 'leaderboard.spirit-war' ? { page: 10, battlefield: 2 } : { page: guild ? 10 : 5 });
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    for (const fact of [title, guild ? '青崖' : '青崖 #101', guild ? '第 46 名' : '排名：第 41 名', '第 66 名', score]) assert.ok(view.text.includes(fact), view.text);
    for (const command of [home, '/排行榜', `/${title} ${guild ? 9 : 4}${operation === 'leaderboard.spirit-war' ? ' 2' : ''}`]) assert.ok(view.commands.includes(command), view.commands.join(','));
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  });
}

test('leaderboard menu exposes the current fishing, world boss and collection buttons', async t => {
  const commands = ['/垂钓 积分榜', '/凶兽排行', '/锻造师榜', '/宝录收藏榜'];
  const { app } = await gameFixture(t, request =>
    businessEnvelope(request.bid, commands.map((command, index) => ({
      ...(index === 0 ? { menuHint: '榜单说明' } : {}),
      menu: { group: index < 2 ? '竞技与活动' : '修仙百业', label: command.slice(1), command, description: '查看榜单' }
    })))
  );
  const result = await app.runHandler(menu, app.events.privateMessage({ text: '/排行榜 玩法榜', platform: 'qq-bot' }));
  assert.equal(result.messages.length, 1);
  const view = inspectMessage(result.messages[0].nodes);
  for (const command of commands) assert.ok(view.commands.includes(command), view.commands.join(','));
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
});

test('paginated catalog exposes all twenty-two buttons through the real router', async t => {
  const names = Array.from({ length: 22 }, (_, i) => `/测试榜${i + 1}`);
  const { app, requests } = await gameFixture(t, request =>
    businessEnvelope(request.bid, names.map((command, i) => ({
      ...(i === 0 ? { menuHint: '榜单说明' } : {}),
      menu: { group: i < 11 ? '实力成长' : '竞技与活动', label: command.slice(1), command, description: '查看榜单' }
    })))
  );
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const [tabIndex, tab] of ['综合榜', '玩法榜'].entries()) for (const page of [1, 2, 3]) {
    const sent = await app.dispatch(app.events.privateMessage({ text: `/排行榜 ${tab} ${page}`, platform: 'qq-bot' }));
    assert.deepEqual(sent.errors, []);
    assert.equal(sent.messages.length, 1);
    const [message] = sent.messages;
    assert.equal(sent.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(message.nodes);
    const offset = (page - 1) * 5;
    const expected = names.slice(tabIndex * 11, (tabIndex + 1) * 11).slice(offset, offset + 5);
    assert.deepEqual(view.commands.filter(command => command.startsWith('/测试榜')), expected);
    assert.deepEqual(view.text.match(/‹▸[^›]+›/g), [`‹▸${tab}›`]);
    const nodes = message.nodes.flatMap(node => node.type === 'Markdown' ? node.value : []);
    const blocks = nodes.filter(node => node.type === 'MD.blockquote');
    blocks.forEach((block, index) => {
      const entry = inspectMessage([{ type: 'Markdown', value: [block] }]);
      assert.match(entry.text, new RegExp(`${expected[index].slice(1)} #${offset + index + 1}\\b`));
      assert.deepEqual(entry.commands, [expected[index]]);
    });
    const navIndex = nodes.findIndex(node => node.type === 'MD.button' && node.options?.data === `/排行榜 ${tab} ${page === 3 ? 2 : page + 1}`);
    const backIndex = nodes.findIndex(node => node.type === 'MD.button' && node.options?.data === '/我的资料');
    assert.ok(navIndex >= 0 && backIndex > navIndex);
    assert.ok(nodes.slice(navIndex + 1, backIndex).some(node => node.type === 'MD.newline'));
  }
  const legacy = await app.dispatch(app.events.privateMessage({ text: '/排行榜 2', platform: 'qq-bot' }));
  assert.deepEqual(inspectMessage(legacy.messages[0].nodes).commands.filter(command => command.startsWith('/测试榜')), names.slice(11, 16));
  assert.equal(requests.length, 7);
});

for (const [currency, operation] of [
  ['灵石', 'leaderboard.spirit-stone'],
  ['灵晶', 'leaderboard.spirit-crystal']
]) {
  test(`${currency}榜 preserves large balances and renders redacted entries`, async t => {
    const base = { level: 0, exp: 0, unlocked: 0, score: 0, progress: 0 };
    const hidden = { ...base, rank: 1, playerId: 0, name: '匿名道友', hidden: true };
    const { app, requests } = await gameFixture(t, request =>
      businessEnvelope(request.bid, {
        page: 1,
        totalPages: 1,
        total: 2,
        items: [hidden, { ...base, rank: 2, playerId: 4, name: '青崖', balance: '9007199254740993' }],
        self: hidden
      })
    );
    await app.mount({ responseRouter: app.run(createGameRouter).router });
    const result = await app.dispatch(app.events.groupMessage({ text: `/${currency}榜`, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(requests.length, 1);
    assert.ok(requests[0].path.endsWith('/' + operation));
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(view.text.includes(`9,007,199,254,740,993 ${currency}`), view.text);
    assert.ok(view.text.includes('匿名道友'));
    assert.equal(view.text.split('余额已隐藏').length - 1, 2);
    assert.deepEqual(view.commands.filter(command => command === '/排行榜'), ['/排行榜']);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  });
}

const guildBoards = [['宗门实力榜','guild-power'],['宗门天骄榜','guild-elite'],['宗门等级榜','guild-level'],['宗门声望榜','guild-prestige'],['宗门财富榜','guild-wealth'],['宗门灵脉榜','guild-vein'],['宗门活跃榜','guild-activity'],['宗门成长榜','guild-growth'],['宗门主线榜','guild-story'],['灵脉宗门榜','spirit-war']];
test('guild tab exposes all ten boards together',async t=>{
 const {app}=await gameFixture(t,request=>businessEnvelope(request.bid,guildBoards.map(([title],i)=>({
 ...(i===0?{menuHint:'榜单说明'}:{}),menu:{group:'宗门榜',label:title,command:'/'+title,description:title}
 }))));
 const router=app.run(createGameRouter);
 await app.mount({responseRouter:router.router});
 for(const text of ['/排行榜 宗门榜','/宗门榜','/宗门排行']){
 const result=await app.dispatch(app.events.groupMessage({text,platform:'qq-bot'}));
 assert.deepEqual(result.errors,[]);
 const view=inspectMessage(result.messages[0].nodes);
 for(const [name] of guildBoards)assert.ok(view.commands.includes('/'+name),view.commands.join(','));
 assert.ok(view.commands.includes('/我的宗门'));
 assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code,ResultCode.Ok);
 }
});
for(const [title,id] of guildBoards.slice(0,8))test(title+' renders my guild, change, gap and return',async t=>{
 const {app,requests}=await gameFixture(t,request=>businessEnvelope(request.bid,{
 page:1,totalPages:1,total:1,items:[],gap:'3 战力',self:{rank:66,playerId:12,name:'玄天宗',level:3,exp:0,unlocked:0,value:'9007199254740993',rankChange:2}
 }));
 const router=app.run(createGameRouter);
 await app.mount({responseRouter:router.router});
 const result=await app.dispatch(app.events.groupMessage({text:'/'+title+' 我的',platform:'qq-bot'}));
 assert.deepEqual(result.errors,[]);
 assert.ok(requests[0].path.endsWith('/leaderboard.'+id));
 const view=inspectMessage(result.messages[0].nodes);
 for(const fact of ['玄天宗','第 66 名','↑2','距上一名：3 战力','9,007,199,254,740,993'])assert.ok(view.text.includes(fact),view.text);
 assert.ok(view.commands.includes('/排行榜 宗门榜'));
 assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code,ResultCode.Ok);
});
