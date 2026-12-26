import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import handler from '../../src/response/activity/res';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

test('群内求援与请战保留目标，确认由出战者独立发起', async t => {
  for (const [label, action, next, intent] of [
    ['发起求援', 'shareCar', '救援', 'rescue'],
    ['发起请战', 'inviteRing', '接手攻擂', 'answerRing']
  ]) {
    const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, {
      Title: label, Lines: ['目标：玄剑宗'], Back: 'home', Buttons: [{ Label: next, Action: intent, Target: 71 }]
    }));
    const run = await app.runHandler(handler, app.events.groupMessage({ text: '/宗门活动 ' + label + ' 1', platform: 'qq-bot' }));
    assert.deepEqual(run.errors, []);
    assert.ok(JSON.stringify(requests[0].body).includes('"action":"' + action + '"'));
    const nodes = JSON.stringify(run.messages[0].nodes);
    assert.ok(nodes.includes('/宗门活动 ' + next + ' 71'));
    assert.ok(!nodes.includes('r1_'));
  }
});

test('首页优先求援、请战和追平机会，群内不透露个人奖励', async t => {
  const { app } = await gameFixture(t, req => businessEnvelope(req.bid, {
    guildSecretRealmWar: { phase: 'idle', activeStartAt: '', activeEndAt: '', maxAttackPerWeek: 0, remainingAttackCount: 0 },
    access: { hasGuild: true }, newcomerVisible: false, giftCodesVisible: false,
    guildDashboard: {
      Lines: ['周奖：每人最高 24000 灵晶', '达标：本宗 2 人 · 还差 1 人', '同心：今日可照料', '待领取：个人残页', '求援：天品', '请战：天下第一擂', '踢馆：追平玄剑宗差 1 分', '投票：今夜截止'],
      Buttons: [{ Label: '接手攻擂', Action: 'answerRing', Target: 51 }]
    }
  }));
  const run = await app.runHandler(handler, app.events.groupMessage({ text: '/宗门活动', platform: 'qq-bot' }));
  assert.deepEqual(run.errors, []);
  const nodes = JSON.stringify(run.messages[0].nodes);
  for (const s of ['宗门风云 · 同门共荣', '达标：本宗 2 人 · 还差 1 人', '周奖：每人最高 24000 灵晶', '/排行榜 宗门榜 综合', '求援：天品', '请战：天下第一擂', '追平玄剑宗', '/宗门活动 接手攻擂 51']) assert.ok(nodes.includes(s), s);
  assert.equal(nodes.split('追平玄剑宗').length - 1, 1);
  assert.ok(nodes.indexOf('追平玄剑宗') > nodes.indexOf('‹宗门踢馆›'));
  assert.ok(nodes.includes('"value":"请战：天下第一擂"},{"type":"MD.button","value":"‹接手攻擂›"'));
  assert.doesNotMatch(nodes, /个人残页|今夜截止|今日可照料/u);
});

test('旧服务端投粮报价自动提交，直接展示回执', async t => {
  const ref = 'r1_1_gr_a_' + 'a'.repeat(24);
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: JSON.stringify(req.body).includes(ref) ? '投入成功' : '投粮', Lines: ['数量：投入 10 灵粮 · 余额 20 → 10', '成长：投入 10 份灵粮，5993.75 → 6000'],
    Ref: JSON.stringify(req.body).includes(ref) ? '' : ref, Back: 'feed', Buttons: []
  }));
  const run = await app.runHandler(handler, app.events.privateMessage({ text: '/宗门活动 投粮 10', platform: 'qq-bot' }));
  assert.deepEqual(run.errors, []);
  assert.equal(requests.length, 2);
  assert.ok(JSON.stringify(requests[1].body).includes(ref));
  assert.match(JSON.stringify(requests[0].body), /"action":"give"/u);
  const nodes = JSON.stringify(run.messages[0].nodes);
  assert.doesNotMatch(nodes, /宗门活动 确认|r1_/u);
  for (const s of ['5993.75 → 6000', '投入成功', '/宗门活动 供养']) assert.ok(nodes.includes(s), s);
});

test('铭牌页保留佩戴操作，返回我的战绩', async t => {
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: '个人铭牌', Lines: ['说明：已收藏的铭牌可继续佩戴'], Back: 'records',
    Buttons: [{ Label: '佩戴山门先锋', Action: 'dress', Target: 1 }]
  }));
  const result = await app.runHandler(handler, app.events.privateMessage({ text: '/宗门活动 个人铭牌', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.match(JSON.stringify(requests[0].body), /"action":"badges"/u);
  const nodes = JSON.stringify(result.messages[0].nodes);
  for (const cmd of ['佩戴 1', '我的战绩']) assert.ok(nodes.includes('/宗门活动 ' + cmd));
});

test('周礼和镖箱分别确认，私聊保留补给选择', async t => {
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: '选择补给方式', Lines: ['周礼：保留镖箱'], Back: 'rewards',
    Buttons: [{ Label: '用周礼', Action: 'supply', Target: 1 }, { Label: '用镖箱', Action: 'supply', Target: 2 }]
  }));
  const command = '/宗门活动 攻擂补给';
  const run = async (text: string) => app.runHandler(handler, app.events.privateMessage({ text, platform: 'qq-bot' }));
  const first = await run(command);
  assert.deepEqual(first.errors, []);
  const nodes = JSON.stringify(first.messages[0].nodes);
  for (const target of [1, 2]) {
    const text = command + ' ' + target;
    assert.ok(nodes.includes(text));
    assert.deepEqual((await run(text)).errors, []);
    const body = JSON.stringify(requests[target].body);
    assert.match(body, /"action":"supply"/u);
    assert.ok(body.includes('"target":' + target));
  }
});

test('群内保留冠军和太古巡游目标，不展示私聊复盘或个人周礼', async t => {
  const { app } = await gameFixture(t, req => businessEnvelope(req.bid, {
    guildSecretRealmWar: { phase: 'idle', activeStartAt: '', activeEndAt: '', maxAttackPerWeek: 0, remainingAttackCount: 0 },
    access: { hasGuild: true }, newcomerVisible: false, giftCodesVisible: false,
    guildDashboard: {
      Lines: ['冠军：上周押镖冠军', '巡游：还差星陨台', '周礼：已使用', '复盘：检查装备'],
      Buttons: [{ Label: '太古巡游', Action: 'journey', Target: 0 }]
    }
  }));
  const run = await app.runHandler(handler, app.events.groupMessage({ text: '/宗门活动', platform: 'qq-bot' }));
  assert.deepEqual(run.errors, []);
  const nodes = JSON.stringify(run.messages[0].nodes);
  for (const s of ['上周押镖冠军', '还差星陨台', '/宗门活动 神兽游历']) assert.ok(nodes.includes(s), s);
  assert.doesNotMatch(nodes, /已使用|检查装备/u);
});

test('战斗回忆优先展示服务端复盘，装备与功法跳转不直接消耗', async t => {
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: '最近战斗回忆', Lines: ['复盘：对方闪过攻击 1 次', '结果：攻擂未胜'], Back: 'records',
    Buttons: [{ Label: '检查装备', Action: 'gear', Target: 0 }, { Label: '功法', Action: 'skills', Target: 0 }]
  }));
  const run = await app.runHandler(handler, app.events.privateMessage({ text: '/宗门活动 战斗回忆', platform: 'qq-bot' }));
  assert.deepEqual(run.errors, []);
  assert.match(JSON.stringify(requests[0].body), /"action":"replay"/u);
  const nodes = JSON.stringify(run.messages[0].nodes);
  for (const s of ['对方闪过攻击 1 次', '/我的装备', '/我的功法']) assert.ok(nodes.includes(s), s);
});

test('灵晶周结显示补差与总额，不重复照料和救援入口', async t => {
  const { app } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: '宗门灵晶', Lines: ['本周：3 天 · 2 类', '建议：免费照料，达标后最高再计 100 灵晶', '护援：首次有效护援 5000，个人胜两宗 2000，取高不叠加', '上周：踢馆 1500', '到账：10800 灵晶 · 含护援补差 800'], Back: 'home',
    Buttons: [{ Label: '免费照料', Action: 'care', Target: 0 }, { Label: '同门救援', Action: 'helpList', Target: 0 }]
  }));
  const result = await app.runHandler(handler, app.events.privateMessage({ text: '/宗门活动 宗门灵晶', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  const nodes = JSON.stringify(result.messages[0].nodes);
  assert.doesNotMatch(nodes, /宗门活动 照料|宗门活动 同门救援/u);
  for (const value of ['最高再计 100 灵晶', '10800 灵晶', '护援补差 800', '/上古遗珍', '/时空活动 商店']) assert.ok(nodes.includes(value), value);
  assert.doesNotMatch(nodes, /功勋|确认 /u);
});

test('我的活动只显示待救镖车和救援按钮', async t => {
  const { app } = await gameFixture(t, req => businessEnvelope(req.bid, {
    guildSecretRealmWar: { phase: 'idle', activeStartAt: '', activeEndAt: '', maxAttackPerWeek: 0, remainingAttackCount: 0 },
    access: { hasGuild: true }, newcomerVisible: false, giftCodesVisible: false,
    guildDashboard: { Lines: ['求援：灵品 #19', '到账：24000'], Buttons: [{ Action: 'rescue', Target: 19, Label: '立即救援' }] }
  }));
  const run = await app.runHandler(handler, app.events.groupMessage({ text: '/我的活动', platform: 'qq-bot' }));
  assert.deepEqual(run.errors, []);
  const nodes = JSON.stringify(run.messages[0].nodes);
  assert.ok(nodes.includes('/宗门活动 救援 19'));
  assert.ok(nodes.includes('求援：灵品 #19'));
  assert.ok(!nodes.includes('到账：24000'));
});

test('私聊显示两宗胜升档差额，未到账时不重复救援入口', async t => {
  const { app } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: '宗门灵晶',
    Lines: [
      '明细：综合榜 3000 · 两宗胜 2000 · 续援 0 · 荣誉 0',
      '提升：首次有效护援还可补 3000 灵晶',
      '护援：首次有效护援 5000，个人胜两宗 2000，取高不叠加',
      '上周：没有灵晶发放记录'
    ],
    Back: 'home',
    Buttons: [{ Label: '同门救援', Action: 'helpList', Target: 0 }]
  }));
  const result = await app.runHandler(handler, app.events.privateMessage({ text: '/宗门活动 宗门灵晶', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  const nodes = JSON.stringify(result.messages[0].nodes);
  for (const value of ['首次有效护援还可补 3000', '个人胜两宗 2000']) assert.ok(nodes.includes(value), value);
  assert.doesNotMatch(nodes, /上古遗珍|时空商店|宗门活动 同门救援/u);
});

test('群聊收到错误账单也只显示私聊入口', async t => {
  const { app } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: '宗门灵晶', Lines: ['到账：10800 灵晶', '建议：救援 #51'], Back: 'home', Buttons: []
  }));
  const result = await app.runHandler(handler, app.events.groupMessage({ text: '/宗门活动 宗门灵晶', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  const nodes = JSON.stringify(result.messages[0].nodes);
  assert.match(nodes, /私聊机器人发送/u);
  assert.doesNotMatch(nodes, /到账|10800|建议|上古遗珍|时空商店/u);
});

test('直接打开宗门动态仅私聊展示待领和个人次数', async t => {
  const { app } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: '宗门动态', Lines: ['达标：本宗 4 人', '待领取：残页', '次数：踢馆余 2', '动员：踢馆争分'], Back: 'home', Buttons: []
  }));
  const message = { text: '/宗门活动 宗门动态', platform: 'qq-bot' };
  for (const privateChat of [true, false]) {
    const event = privateChat ? app.events.privateMessage(message) : app.events.groupMessage(message);
    const result = await app.runHandler(handler, event);
    assert.deepEqual(result.errors, []);
    const nodes = JSON.stringify(result.messages[0].nodes);
    assert.ok(nodes.includes('本宗 4 人') && nodes.includes('踢馆争分'));
    assert.equal(nodes.includes('残页'), privateChat);
    assert.equal(nodes.includes('踢馆余 2'), privateChat);
  }
});

test('宗门活动仅在私聊请求个人待领与次数', async t => {
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, {
    guildSecretRealmWar: { phase: 'idle', activeStartAt: '', activeEndAt: '', maxAttackPerWeek: 0, remainingAttackCount: 0 },
    access: { hasGuild: true }, newcomerVisible: false, giftCodesVisible: false,
    guildDashboard: { Lines: ['达标：本宗 2 人', '待领取：残页'], Buttons: [] }
  }));
  const message = { text: '/宗门活动', platform: 'qq-bot' };
  for (const privateChat of [false, true]) {
    const event = privateChat ? app.events.privateMessage(message) : app.events.groupMessage(message);
    const result = await app.runHandler(handler, event);
    assert.deepEqual(result.errors, []);
    const request = requests.at(-1)!;
    assert.ok(request.path.endsWith('/activity.hub'));
    assert.equal(JSON.stringify(request.body).includes('"private":true'), privateChat);
    assert.equal(JSON.stringify(result.messages[0].nodes).includes('待领取：残页'), privateChat);
  }
});

test('私聊手动投粮直接展示投入回执，不再请求确认', async t => {
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: '投入成功', Lines: ['成长：9012', '投粮：投入 12 份 · 成长 +12 · 剩余 0 份'],
    Ref: '', Back: 'beast', Buttons: []
  }));
  const run = await app.runHandler(handler, app.events.privateMessage({ text: '/宗门活动 投粮 12', platform: 'qq-bot' }));
  assert.deepEqual(run.errors, []);
  assert.equal(requests.length, 1);
  assert.match(JSON.stringify(requests[0].body), /"action":"give"/u);
  assert.match(JSON.stringify(requests[0].body), /"target":12/u);
  const nodes = JSON.stringify(run.messages[0].nodes);
  assert.match(nodes, /投入成功.*投入 12 份.*剩余 0 份/u);
  assert.doesNotMatch(nodes, /确认投入|宗门活动 确认/u);
});

test('战报不重复个人次数，纪念册只出现一次，保留不同战斗记录', async t => {
  const { app } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: '宗门交锋', Lines: ['今日：踢馆余 1 · 押镖余 2', '记录：夺旗', '记录：守擂'], Back: 'home',
    Buttons: [{ Label: '纪念册', Action: 'historyBook', Target: 0 }, { Label: '纪念册', Action: 'historyBook', Target: 0 }]
  }));
  const result = await app.runHandler(handler, app.events.privateMessage({ text: '/宗门活动 宗门战报', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  const nodes = JSON.stringify(result.messages[0].nodes);
  assert.match(nodes, /记录：夺旗.*记录：守擂/u);
  assert.doesNotMatch(nodes, /踢馆余/u);
  assert.equal(nodes.split('/宗门活动 宗门纪念册').length - 1, 1);
});
