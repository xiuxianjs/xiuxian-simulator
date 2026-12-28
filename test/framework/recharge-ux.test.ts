import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import catalog from '../../src/response/recharge/info/res';
import first from '../../src/response/recharge/firstRechargeInfo/res';
import newcomer from '../../src/response/recharge/newcomerInfo/res';
import weekly from '../../src/response/recharge/weeklyRebateInfo/res';
import claimFirst from '../../src/response/recharge/firstRechargeClaim/res';
import claimNewcomer from '../../src/response/recharge/newcomerClaim/res';
import claimWeekly from '../../src/response/recharge/weeklyRebateClaim/res';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });
const names = { items: {}, equipments: {}, skills: {} };
const reward = { spiritStone: 10, spiritCrystal: 0, spiritMilk: 0, items: [], rewardText: '灵石 +10' };
const issued = [{ type: 'currency', name: '灵石', amount: 10 }];
const packages = ['normal', 'month_card', 'seclusion_pass', 'first_charge'].map((packageType, index) => ({
  id: index + 1, name: ['灵石礼包', '月卡', '金手指', '优惠礼包'][index], packageType,
  priceAmount: 650, priceYuan: 6.5, grantSpiritStone: 10, grantSpiritCrystal: 0, grantSpiritMilk: 0, boughtCount: 0,
  grantItemsJson: '[]', grantEquipmentsJson: '[]', grantSkillsJson: '[]', description: '实际套餐描述',
  resolvedLimitPeriod: 'lifetime', doubleAvailable: index === 0, limitText: ' · 限购1次', doubleText: index === 0 ? ' · 首充双倍' : '', rewardParts: ['灵石 +10']
}));
const catalogData = { catalog: { packages, rewardNames: names, sponsor: { totalYuan: 0, thresholdYuan: 648, remainingYuan: 648, hasThemePermission: false }, activityPackages: [], benefitView: { sponsorIntro: '后端兼容权益说明', monthCardPrivilegeLines: ['月卡实际权益'], seclusionPassPrivilegeLines: ['金手指实际权益'], seclusionPassFallbackLine: '金手指暂未开放' } }, showNewcomerRebate: true, showWeeklyRebate: false };
function quotes(nodes: NonNullable<Parameters<typeof inspectMessage>[0]>) {
  return nodes.flatMap(node => node.type === 'Markdown' ? node.value.filter(child => child.type === 'MD.blockquote') : []).map(quote => {
    assert.equal(quote.type, 'MD.blockquote');
    if (quote.type !== 'MD.blockquote' || !Array.isArray(quote.value)) throw Error('Expected structured quote');
    return inspectMessage([{ type: 'Markdown', value: quote.value }]);
  });
}
for (const privateChat of [false, true]) {
  test(`充值套餐标题与购买在引用外，权益奖励在引用内（${privateChat ? '私聊' : '群聊'}）`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, catalogData));
    for (const [i, category] of ['道晶套餐', '月卡', '金手指', '优惠礼包'].entries()) {
      const event = privateChat ? app.events.privateMessage({ text: `/充值 ${category}`, platform: 'qq-bot' }) : app.events.groupMessage({ text: `/充值 ${category}`, platform: 'qq-bot' });
      const result = await app.runHandler(catalog, event);
      assert.equal(requests.length, i + 1); assert.equal(result.messages.length, 1);
      const message = result.messages[0];
      assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
      if (!privateChat) {
        const view = inspectMessage(message.nodes);
        assert.match(view.text, /仅限私聊/);
        assert.ok(!view.commands.some(c => c.startsWith('/充值购买')));
        assert.doesNotMatch(view.text, /¥|实际套餐描述/);
        continue;
      }
      const cards = quotes(message.nodes); assert.equal(cards.length, 1);
      const pkg = packages[i]; const card = cards[0];
      const view = inspectMessage(message.nodes);
      assert.match(view.text, /¥6.50/); assert.ok(view.text.includes(pkg.name));
      assert.ok(card.text.includes(pkg.description)); assert.ok(card.text.includes('灵石 +10'));
      assert.ok(view.text.includes('限购1次')); assert.deepEqual(card.commands, []);
      assert.ok(view.commands.includes(`/充值购买 ${pkg.id}`));
      if (i === 0) assert.match(view.text, /首充双倍/);
      if (i === 1) assert.match(card.text, /月卡实际权益/);
      if (i === 2) assert.match(card.text, /金手指实际权益/);
      assert.ok(view.commands.includes('/充值')); assert.ok(view.commands.includes('/我的订单'));
      assert.ok(view.commands.includes('/我的权益'));
    }
  });
}
test('首充各档位保持资格，一键领取覆盖全部档位',async t=>{
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,{names,tiers:['claimable','claimed','locked'].map((status,i)=>({tierAmountYuan:[6,18,30][i],status,rewards:[],rewardText:`灵石 +${10+i}`}))}));
  const result=await app.runHandler(first,app.events.privateMessage({text:'/礼包奖励',platform:'qq-bot'}));
  assert.equal(requests.length,1);assert.equal(result.messages.length,1);const m=result.messages[0];assert.equal(result.actions[m.actionIndex].results?.[0].code,ResultCode.Ok);
  const cards=quotes(m.nodes);assert.equal(cards.length,3);assert.deepEqual(cards.map(c=>c.commands),[[],[],[]]);assert.deepEqual(inspectMessage(m.nodes).commands.filter(c=>c.startsWith('/领取礼包奖励')),['/领取礼包奖励 全部']);
  for(const [i,status]of ['可领取','已领取','未解锁'].entries()){assert.ok(cards[i].text.includes(status));assert.ok(cards[i].text.includes(`灵石 +${10+i}`));}
  assert.doesNotMatch(inspectMessage(m.nodes).text,/首次充值30元|【奖励档位】/);assert.ok(inspectMessage(m.nodes).commands.includes('/充值'));
});
test('新人返利保留分币精度，领取动作跟随服务端资格',async t=>{
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,{contentDays:14,isInPeriod:true,daysSinceRegistration:0,currentDay:1,todayRechargedAmount:1250,thresholdAmount:3000,claimedDays:[],todayRewardClaimed:false,maxClaimableDay:1,itemNames:{},rewards:[{...reward,day:1,claimed:false,canClaim:true,statusTag:'可领取'}]}));
  const result=await app.runHandler(newcomer,app.events.privateMessage({text:'/新人返利',platform:'qq-bot'}));
  assert.equal(requests.length,1);assert.equal(result.messages.length,1);const m=result.messages[0];assert.equal(result.actions[m.actionIndex].results?.[0].code,ResultCode.Ok);
  assert.match(inspectMessage(m.nodes).text,/合资格实付 12\.50元 \/ 门槛 30元/);assert.deepEqual(quotes(m.nodes)[0].commands,[]);assert.ok(inspectMessage(m.nodes).commands.includes('/新人返利领取 全部'));
});
test('周返利保留实际周次、金额与奖品',async t=>{
  const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,{eligible:true,minAccountDays:14,dailyThresholdAmount:3000,daysSinceRegistration:15,todayDayOfWeek:1,todayLabel:'周一',weekStart:'2026-10-19',todayRechargedAmount:1250,todayRechargedYuan:12.5,todayRechargeText:'12.50',thresholdYuan:30,claimedDays:[],canClaimToday:true,canClaimBonus:false,rewards:[{...reward,day:1,label:'周一',statusTag:'可领取',canClaim:true}]}));
  const result=await app.runHandler(weekly,app.events.privateMessage({text:'/周周返利',platform:'qq-bot'}));
  assert.equal(requests.length,1);assert.equal(result.messages.length,1);const m=result.messages[0];assert.equal(result.actions[m.actionIndex].results?.[0].code,ResultCode.Ok);
  assert.match(inspectMessage(m.nodes).text,/12.50元\/30元/);const card=quotes(m.nodes)[0];assert.match(card.text,/周一 · 可领取/);assert.deepEqual(card.commands,[]);assert.ok(inspectMessage(m.nodes).commands.includes('/周周返利'));
});
for (const [handler, command, data, label, back] of [
  [claimFirst, '/领取礼包奖励 6', {tierYuan:6,issued}, '结果：已领取 6 元档', '/礼包奖励'],
  [claimNewcomer, '/新人返利领取 1', {dayIndex:1,reward:{spiritStone:10,spiritCrystal:0,spiritMilk:0,itemIds:'[]'},itemNames:{},rewardText:'灵石 +10'}, '第1天', '/新人返利'],
  [claimWeekly, '/周周返利领取 1', {dayIndex:1,issued}, '周一', '/周周返利']
] as const) {
  test(`${command}的到账结果和返回入口风格一致`,async t=>{
    const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,data));
    const result=await app.runHandler(handler,app.events.privateMessage({text:command,platform:'qq-bot'}));
    assert.equal(requests.length,1);assert.equal(result.messages.length,1);const m=result.messages[0];assert.equal(result.actions[m.actionIndex].results?.[0].code,ResultCode.Ok);
    const cards=quotes(m.nodes);assert.equal(cards.length,1);assert.ok(cards[0].text.includes(command.startsWith('/领取礼包奖励') ? label : `${label} · 已领取`));assert.ok(cards[0].text.includes('灵石'));assert.ok(cards[0].text.includes('10'));
    assert.ok(inspectMessage(m.nodes).commands.includes(back));
  });
}

test('充值首页只列分类，保留首充、权益和订单入口', async t => {
  const data = structuredClone(catalogData);
  data.catalog.packages = data.catalog.packages.filter(p => p.packageType !== 'first_charge');
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  for (const privateChat of [false, true]) {
    const event = privateChat ? app.events.privateMessage({ text: '/充值', platform: 'qq-bot' }) : app.events.groupMessage({ text: '/充值', platform: 'qq-bot' });
    const result = await app.runHandler(catalog, event);
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    assert.equal(quotes(message.nodes).length, 0);
    const view = inspectMessage(message.nodes);
    assert.deepEqual(view.commands.slice(-5), ['/我','/属性面板','/查看主线','/我的活动','/商店']);
    if (!privateChat) {
      assert.match(view.text, /仅限私聊/);
      assert.ok(!view.commands.includes('/充值 月卡'));
      continue;
    }
    assert.deepEqual(view.commands.slice(0, -5), ['/充值 道晶套餐', '/充值 月卡', '/充值 金手指', '/充值 灵脉租契', '/充值 日礼包', '/充值 周礼包', '/充值 月礼包', '/垂钓 礼包', '/充值 首充礼包', '/我的权益', '/我的订单']);
    assert.match(view.text, /选择商品类别/);
    assert.doesNotMatch(view.text, /¥|奖励档位|双卡/);
  }
  assert.deepEqual(requests.map(request => request.path), Array(2).fill('/api/v2/robot/business/recharge.catalog'));
});

test('月卡缺卡在商品详情显示暂未开放且不提供购买', async t => {
  const data = structuredClone(catalogData);
  data.catalog.packages = data.catalog.packages.filter(p => p.packageType !== 'month_card');
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  const result = await app.runHandler(catalog, app.events.privateMessage({ text: '/充值 月卡', platform: 'qq-bot' }));
  assert.equal(result.messages.length, 1);
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(result.messages[0].nodes);
  assert.match(view.text, /月卡暂未开放/);
  assert.ok(!view.commands.some(command => command.startsWith('/充值购买')));
  assert.ok(view.commands.includes('/我的权益 月卡'));
});

for (const [handler, command, data] of [
  [claimFirst, '/领取礼包奖励 1', { tierYuan: 1, issued: [{ type: 'equipment', name: '铁剑', amount: 1 }, { type: 'item', name: '精力丹', amount: 5 }] }],
  [claimWeekly, '/周周返利领取 1', { dayIndex: 1, issued: [{ type: 'item', name: '精力丹', amount: 5 }, { type: 'item', name: '元力丹', amount: 3 }] }]
] as const) {
  test(`${command}的领取回执保留完整物品名称，旧空名称回执不变成裸数量`, async t => {
    let missing = false;
    const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, missing ? { ...data, issued: data.issued.map(item => ({ ...item, name: ' ' })) } : data));
    for (const blank of [false, true]) {
      missing = blank;
      const result = await app.runHandler(handler, app.events.privateMessage({ text: command, platform: 'qq-bot' }));
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1);
      assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
      const view = inspectMessage(result.messages[0].nodes);
      assert.match(view.text, /已领取/);
      if (blank) {
        assert.match(view.text, /名称暂缺/);
        assert.doesNotMatch(view.text, /获得：x|、x/);
      } else {
        for (const item of data.issued) assert.ok(view.text.includes(`${item.name}x${item.amount}`));
      }
      assert.equal(requests.length, blank ? 2 : 1);
    }
  });
}


test('充值首页只保留首充和优惠礼包入口，两类商品各自查看', async t => {
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, catalogData));
  const result = await app.runHandler(catalog, app.events.privateMessage({ text: '/充值', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  const message = result.messages[0];
  assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(message.nodes);
  assert.ok(view.commands.includes('/充值 首充礼包'));
  assert.ok(view.commands.includes('/充值 优惠礼包'));
  assert.ok(!view.commands.some(command => command.startsWith('/领取礼包奖励 ') || command.startsWith('/充值购买 ')));
  assert.deepEqual(requests.map(request => request.path), ['/api/v2/robot/business/recharge.catalog']);
});

test('首充两个入口共用五档分页，保留可领取状态和各自回翻指令', async t => {
  const tiers = Array.from({ length: 6 }, (_, i) => ({ tierAmountYuan: i + 1, status: 'claimable', rewards: [], rewardText: '奖励' + (i + 1) }));
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, { names, tiers }));
  for (const [command, handler] of [['/充值 首充礼包', catalog], ['/礼包奖励', first]] as const) {
    for (const page of [1, 2]) {
      const result = await app.runHandler(handler, app.events.privateMessage({ text: command + ' ' + page, platform: 'qq-bot' }));
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1);
      assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
      const cards = quotes(result.messages[0].nodes);
      assert.equal(cards.length, page === 1 ? 5 : 1);
      const view = inspectMessage(result.messages[0].nodes);
      assert.match(view.text, /条件：符合活动规则的单笔实付达到档位金额/);
      assert.deepEqual(view.commands.filter(c=>c.startsWith('/领取礼包奖励')),['/领取礼包奖励 全部']);
      assert.ok(view.commands.includes(command + ' ' + (page === 1 ? 2 : 1)));
      assert.ok(!view.commands.some(c => c.startsWith('/充值购买')));
      assert.ok(view.commands.includes('/充值') && view.commands.includes('/我的权益'));
    }
  }
  assert.deepEqual(requests.map(request => request.path), Array(4).fill('/api/v2/robot/business/recharge.first-info'));
});

test('首充信息读取失败时保留原入口刷新及返回', async t => {
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, {}));
  const result = await app.runHandler(catalog, app.events.privateMessage({ text: '/充值 首充礼包', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(result.messages.length, 1);
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(result.messages[0].nodes);
  assert.match(view.text, /首充奖励暂未获取/);
  assert.ok(view.commands.includes('/充值'));
  assert.ok(view.commands.includes('/充值 首充礼包'));
  assert.ok(!view.commands.some(c => c.startsWith('/领取礼包奖励')));
});

test('首充批领只请求一次，按回执展示实际到账的两档',async t=>{
 const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,{claims:[{tierYuan:1,issued},{tierYuan:30,issued}]}));
 const input='/领取礼包奖励 全部';
 const result=await app.runHandler(claimFirst,app.events.privateMessage({text:input,platform:'qq-bot'}));
 assert.equal(requests.length,1);assert.deepEqual(requests[0].body.arguments,{input});
 const message=result.messages[0];
 assert.equal(result.actions[message.actionIndex].results?.[0].code,ResultCode.Ok);
 const view=inspectMessage(message.nodes);
 assert.match(view.text,/已领取 2 档首充奖励/);assert.match(view.text,/1 元档/);assert.match(view.text,/30 元档/);
 assert.equal(quotes(message.nodes).length,2);
 assert.ok(!view.commands.some(c=>c.startsWith('/领取礼包奖励')));
});

test('今日已发仍显示历史可领，批领只发送一条指令',async t=>{
 const query={contentDays:14,isInPeriod:true,daysSinceRegistration:3,currentDay:3,todayRechargedAmount:3000,thresholdAmount:3000,claimedDays:[3],todayRewardClaimed:true,maxClaimableDay:2,itemNames:{},rewards:[1,2,3,4].map(day=>({...reward,day,claimed:day===3,canClaim:day<3,statusTag:day<3?'历史可领':day===3?'✓已领取':'未解锁'}))};
 const claims=[1,2].map(dayIndex=>({dayIndex,reward:{spiritStone:10,spiritCrystal:0,spiritMilk:0,itemIds:'[]'},itemNames:{},rewardText:'灵石 +10'}));
 const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,r.path.endsWith('newcomer-claim')?{claims}:query));
 const run=async(handler:typeof newcomer,text:string)=>inspectMessage((await app.runHandler(handler,app.events.privateMessage({text,platform:'qq-bot'}))).messages[0].nodes);
 const view=await run(newcomer,'/新人返利');
 assert.match(view.text,/第1天 · 历史可领/);
 assert.deepEqual(view.commands.filter(c=>c.startsWith('/新人返利领取')),['/新人返利领取 全部']);
 const receipt=await run(claimNewcomer,'/新人返利领取 全部');
 assert.match(receipt.text,/第1天 · 已领取/);
 assert.match(receipt.text,/第2天 · 已领取/);
 assert.doesNotMatch(receipt.text,/第[34]天/);
 assert.equal(requests.length,2);
});

test('无首充档位不出现领取，历史回执不会误报整批到账',async t=>{
 const {app,requests}=await gameFixture(t,r=>businessEnvelope(r.bid,r.path.endsWith('first-info')?{names,tiers:[]}:{tierYuan:6,issued}));
 const run=async(handler:typeof first | typeof claimFirst,text:string)=>inspectMessage((await app.runHandler(handler,app.events.privateMessage({text,platform:'qq-bot'}))).messages[0].nodes);
 const view=await run(first,'/礼包奖励');
 assert.match(view.text,/暂无首充奖励/);
 assert.ok(!view.commands.some(c=>c.startsWith('/领取礼包奖励')));
 const stale=await run(claimFirst,'/领取礼包奖励 全部');
 assert.match(stale.text,/暂未确认/);
 assert.doesNotMatch(stale.text,/已领取/);
 assert.equal(requests.length,2);
});

test('充值目录按服务端权益和限购状态控制支付入口，区分空目录与查询失败', async t => {
  const panel = { monthCardActive: true, monthCardDays: 180, seclusionActive: false, seclusionDays: 0, maxDays: 180,
    cardDays: { 2: 30, 3: 15 }, blocked: { 1: '已达限购次数', 2: '剩余天数已达上限', 3: '该类别有未完成订单，请查看我的订单' } };
  let data: unknown = { ...catalogData, panel };
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  const run = async (text: string) => inspectMessage((await app.runHandler(catalog, app.events.privateMessage({ text, platform: 'qq-bot' }))).messages[0].nodes);
  const home = await run('/充值信息');
  assert.deepEqual(requests[0].body.arguments, { private: true, projection: 'bubble' });
  assert.match(home.text, /月卡：生效中 · 剩余180天/);
  assert.match(home.text, /金手指：未生效/);
  for (const [i, section] of ['道晶套餐','月卡','金手指'].entries()) {
    const view = await run('/充值 ' + section);
    assert.ok(view.text.includes(panel.blocked[(i+1) as 1|2|3]));
    assert.ok(!view.commands.some(c => c.startsWith('/充值购买')));
    if (i > 0) assert.ok(view.text.includes('增加' + panel.cardDays[(i+1) as 2|3] + '天有效期'));
    assert.ok(view.commands.includes('/我的订单'));
  }
  assert.ok((await run('/充值 优惠礼包')).commands.includes('/充值购买 4'));
  data = { ...catalogData, catalog: { ...catalogData.catalog, packages: [] } };
  assert.match((await run('/充值 道晶套餐')).text, /暂无套餐上架/);
  data = {};
  const failed = await run('/充值 月卡');
  assert.match(failed.text, /加载失败/);
  assert.ok(failed.commands.includes('/充值 月卡') && failed.commands.includes('/我的权益'));
});

test('首充跨页只提供一次批领，已领、无可领和未知结果均不重复提交', async t => {
  const tiers = Array.from({ length: 6 }, (_, i) => ({ tierAmountYuan: i + 1, status: i === 5 ? 'claimable' : 'claimed', rewards: [], rewardText: '灵石 +1' }));
  let reason = '';
  const { app, requests } = await gameFixture(t, r => reason
    ? businessEnvelope(r.bid, undefined, [{ title: '', heading: '', text: reason, buttons: [], advice: [] }])
    : businessEnvelope(r.bid, { names, tiers }));
  const run = async (handler: typeof first | typeof claimFirst, text: string) => inspectMessage((await app.runHandler(handler, app.events.groupMessage({ text, platform: 'qq-bot' }))).messages[0].nodes);
  const page = await run(first, '/礼包奖励');
  assert.match(page.text, /可领取 1 档，已领取 5 档/);
  assert.deepEqual(page.commands.filter(c => c.startsWith('/领取礼包奖励')), ['/领取礼包奖励 全部']);
  assert.deepEqual(page.commands.slice(-5), ['/我','/属性面板','/查看主线','/我的活动','/商店']);
  tiers[5].status = 'claimed';
  assert.match((await run(first, '/礼包奖励')).text, /全部已领取/);
  for (const [message, state] of [['奖励已领取', '已领取'], ['当前没有可领取的首充奖励。', '暂无可领'], ['领取失败，请稍后再试。', '结果待核对']]) {
    reason = message;
    const receipt = await run(claimFirst, '/领取礼包奖励 全部');
    assert.ok(receipt.text.includes('状态：' + state));
    assert.ok(receipt.commands.includes('/礼包奖励') && receipt.commands.includes('/充值'));
    assert.ok(!receipt.commands.some(c => c.startsWith('/领取礼包奖励')));
  }
  assert.equal(requests.length, 5);
});

test('新人返利结束、无可领和回执待核对均隐藏领取操作', async t => {
  let reason = '';
  const data = { contentDays: 14, isInPeriod: true, daysSinceRegistration: 3, currentDay: 3,
    todayRechargedAmount: 1250, thresholdAmount: 3000, claimedDays: [1], todayRewardClaimed: false, maxClaimableDay: 0,
    itemNames: {}, rewards: [{ ...reward, day: 1, claimed: true, canClaim: false, statusTag: '✓已领取' }] };
  const { app, requests } = await gameFixture(t, r => reason
    ? businessEnvelope(r.bid, undefined, [{ title: '', heading: '', text: reason, buttons: [], advice: [] }])
    : businessEnvelope(r.bid, data));
  const run = async (handler: typeof newcomer | typeof claimNewcomer, text: string) =>
    inspectMessage((await app.runHandler(handler, app.events.groupMessage({ text, platform: 'qq-bot' }))).messages[0].nodes);
  const list = await run(newcomer, '/新人返利');
  assert.match(list.text, /注册日起共 14 天/);
  assert.match(list.text, /暂无可领/);
  assert.ok(!list.commands.includes('/新人返利领取 全部'));
  reason = '您已过新人期，无法参与充值狂欢活动。';
  assert.match((await run(newcomer, '/新人返利')).text, /活动已结束/);
  for (const [message, status] of [['该天奖励已领取', '已领取'], ['当前没有可领取的新人返利', '暂无可领'], ['您已过新人期', '活动已结束'], ['领取失败', '结果待核对']]) {
    reason = message;
    const view = await run(claimNewcomer, '/新人返利领取 全部');
    assert.ok(view.text.includes('状态：' + status));
    assert.ok(view.commands.includes('/新人返利') && view.commands.includes('/充值'));
    assert.ok(!view.commands.includes('/新人返利领取 全部'));
    assert.deepEqual(view.commands.slice(-5), ['/我','/属性面板','/查看主线','/我的活动','/商店']);
  }
  assert.equal(requests.length, 6);
});
