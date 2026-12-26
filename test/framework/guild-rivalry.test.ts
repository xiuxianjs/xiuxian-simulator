import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { getConfig, shutdownLogger } from 'alemonjs';
import handler from '../../src/response/activity/res';
import { rivalryBubble } from '../../src/response/guild/rivalry/res';
import { businessEnvelope, gameFixture } from './fixture';

after(async () => {
  getConfig().dispose();
  await shutdownLogger();
});
const ref = 'r1_1_gr_a_' + 'a'.repeat(24);
for (const [title, action] of Object.entries({
  宗门战报: 'news',
  踢馆: 'kick',
  押镖: 'escort',
  镇宗神兽: 'beast',
  天下擂台: 'rings',
  宗门灵晶: 'weeklyPay'
})) {
  test(title, async t => {
    const { app, requests } = await gameFixture(t, req =>
      businessEnvelope(req.bid, { Title: title, Lines: ['状态：可参与'], Back: 'home', Buttons: [{ Label: '看交锋', Action: 'news', Target: 0 }], Ref: '' })
    );
    const event = { text: '/宗门活动 ' + title, platform: 'qq-bot' };
    const run = await app.runHandler(handler, action === 'weeklyPay' ? app.events.privateMessage(event) : app.events.groupMessage(event));
    assert.equal(requests[0]?.path, '/api/v2/robot/business/guild.rivalry');
    assert.match(JSON.stringify(requests[0].body), new RegExp('"action":"' + action + '"'));
    assert.ok(JSON.stringify(requests[0].body).includes('"private":' + (action === 'weeklyPay')));
    const nodes = JSON.stringify(run.messages[0].nodes);
    assert.doesNotMatch(nodes, /宗门活动 确认|r1_/u);
    assert.equal(requests.length, 1);
    assert.ok(nodes.includes('/宗门活动 宗门战报'));
  });
}
test('过期格式和非法参数不发请求', async t => {
  const { app, requests } = await gameFixture(t, () => {
    throw Error('unexpected');
  });
  for (const text of ['/宗门活动 确认 fake', '/宗门活动 踢馆 -1', '/宗门活动 unknown']) {
    const run = await app.runHandler(handler, app.events.groupMessage({ platform: 'qq-bot', text }));
    assert.match(run.messages[0].text, /已过期/);
  }
  assert.equal(requests.length, 0);
});

test('选择山门后直接返回战报，沿用同一目标且不发送确认按钮', async t => {
  const { app, requests } = await gameFixture(t, req =>
    businessEnvelope(req.bid, {
      Title: JSON.stringify(req.body).includes(ref) ? '踢馆战报' : '宗门踢馆',
      Lines: ['状态：可挑战'],
      Back: 'home',
      Buttons: [{ Label: '看第一宗', Action: 'gate', Target: 26 }],
      Ref: JSON.stringify(req.body).includes('"action":"gate"') ? ref : ''
    })
  );
  const send = (text: string) => app.runHandler(handler, app.events.groupMessage({ platform: 'qq-bot', text }));
  const first = await send('/宗门活动 踢馆');
  const nodes = JSON.stringify(first.messages[0].nodes);
  assert.ok(nodes.includes('/宗门活动 挑战山门 26'));
  assert.ok(nodes.includes('"/宗门活动"'));
  const result = await send('/宗门活动 挑战山门 26');
  assert.equal(requests.length, 3);
  assert.match(JSON.stringify(result.messages[0].nodes), /踢馆战报/u);
  assert.doesNotMatch(JSON.stringify(result.messages), /宗门活动 确认|r1_/u);
  assert.match(JSON.stringify(requests[1].body), /"action":"gate"/);
  assert.match(JSON.stringify(requests[1].body), /"target":26/);
  assert.ok(JSON.stringify(requests[2].body).includes('"ref":"' + ref + '"'));
});

test('宗门活动接入战旗、救援、助威和进化，保留目标编号', async t => {
  const { app, requests } = await gameFixture(t, req =>
    businessEnvelope(req.bid, {
      Title: '宗门恩怨',
      Lines: ['范围：近七个自然日'],
      Back: 'news',
      Ref: '',
      Buttons: [
        { Label: '去踢馆', Action: 'gate', Target: 26 },
        { Label: '同门救援', Action: 'helpList', Target: 0 },
        { Label: '进化投票', Action: 'evolve', Target: 0 }
      ]
    })
  );
  for (const [name, action] of Object.entries({ 擂台对阵:'arenaPairs',破阵榜:'breaks',宗门协助:'requests',协助详情:'call',撤回请求:'cancelCall',请求护送:'askEscort',请求拦截:'askRaid',复仇追镖:'pursuit',押镖对阵:'matchups',宗门纪念册:'historyBook',战旗纹样:'weave',赠礼印记:'signature',游历图志:'routes',宗门同心:'union',宗门周报:'recap',同心庆典:'festival',战报主题:'theme',旗鼓相当:'peers',推荐对手:'peers',补录残篇:'trace',古道碑帖:'folio',佩戴旗饰:'trim',自藏碑文:'keepStone',宗门拓碑:'publishStone',宗门动态:'dashboard',名场面:'highlights',成长记忆:'memories',共同图鉴:'album',成就战旗:'achievements',途中照看:'joinTrip',同行名单:'travellers',宗门恩怨: 'rivals', 换旗: 'pattern', 救援: 'rescue', 助威: 'cheer', 进化投票: 'vote', 展示异色: 'paint' })) {
    const run = await app.runHandler(handler, app.events.groupMessage({ platform: 'qq-bot', text: '/宗门活动 ' + name + ' 2' }));
    const data = JSON.stringify(requests.at(-1)?.body);
    assert.ok(data.includes('"action":"' + action + '"') && data.includes('"target":2'));
    const nodes = JSON.stringify(run.messages[0].nodes);
    for (const button of ['挑战山门 26', '同门救援', '神兽进化', '宗门战报']) assert.ok(nodes.includes('/宗门活动 ' + button));
  }
});

test('宗门页按服务端真实资格置顶救援，保留灵脉入口',async t=>{
 const {app,requests}=await gameFixture(t,req=>businessEnvelope(req.bid,{
 guildSecretRealmWar:{phase:'idle',activeStartAt:'',activeEndAt:'',maxAttackPerWeek:0,remainingAttackCount:0},
 access:{hasGuild:true},newcomerVisible:false,giftCodesVisible:false,
 guildDashboard:{Lines:['求援：天品 #7','踢馆：追平玄剑宗差 1 分'],Buttons:[{Label:'立即救援',Action:'rescue',Target:7},{Label:'争夺镖车',Action:'cars',Target:0}]}
 }))
 const run=await app.runHandler(handler,app.events.groupMessage({platform:'qq-bot',text:'/宗门活动'}))
 const nodes=JSON.stringify(run.messages[0].nodes)
 for(const str of ['追平玄剑宗差 1 分','/宗门活动 救援 7','/宗门活动 天下镖行','/宗门活动 宗门动态','/灵脉攻防战'])assert.ok(nodes.includes(str),str)
 assert.equal(requests.length,1)
})

test('铭牌直接佩戴，其他操作仍校验确认指令长度',async t=>{
 const {app,requests}=await gameFixture(t,req=>businessEnvelope(req.bid,{
 Title:'已佩戴',Lines:['铭牌：山门先锋'],Back:'badges',Buttons:null,Ref:''
 }))
 const send=(text:string)=>app.runHandler(handler,app.events.privateMessage({platform:'qq-bot',text}))
 const first=await send('/宗门活动 佩戴 1')
 const nodes=JSON.stringify(first.messages[0].nodes)
 assert.ok(nodes.includes('/宗门活动 个人铭牌'))
 assert.doesNotMatch(nodes,/宗门活动 确认|取消并返回/u)
 await send('/宗门活动 确认 '+ref)
 assert.match(JSON.stringify(requests[0].body),/"action":"dress"/)
 assert.ok(JSON.stringify(requests[1].body).includes(ref))
 const prefix='/宗门活动 确认 r1_1_gr_'
 const boundary=prefix+'a'.repeat(80-prefix.length-25)+'_'+'b'.repeat(24)
 await send(boundary)
 await send(boundary.replace('gr_', 'gr_a'))
 await send(boundary.slice(0,-1))
 assert.equal(requests.length,3)
})

test('同心活动可追讨、参加庆典、选择神兽路线，保留服务端目标和返回按钮',async t=>{
 const {app,requests}=await gameFixture(t,req=>businessEnvelope(req.bid,{
 Title:'宗门同心',Lines:['本周：7/14 · 2 人同行'],Back:'home',Ref:'',
 Buttons:[{Label:'追讨失镖',Action:'gate',Target:23},{Label:'参加庆典',Action:'festival',Target:0},{Label:'顺性探路',Action:'travel',Target:4},{Label:'上周周报',Action:'recap',Target:0}]
 }))
 const send=(text:string)=>app.runHandler(handler,app.events.groupMessage({platform:'qq-bot',text}))
 const first=await send('/宗门活动 宗门同心')
 const nodes=JSON.stringify(first.messages[0].nodes)
 for(const [command,action,target] of [['挑战山门 23','gate',23],['同心庆典','festival',0],['出发游历 4','travel',4],['宗门周报','recap',0]] as const){
 const text='/宗门活动 '+command
 assert.ok(nodes.includes(text))
 await send(text)
 const data=JSON.stringify(requests.at(-1)?.body)
 assert.ok(data.includes('"action":"'+action+'"')&&data.includes('"target":'+target))
 }
 assert.ok(nodes.includes('"/宗门活动"'))
})

test('押镖对阵保留对手、排行榜并返回押镖战报',async t=>{
 const {app,requests}=await gameFixture(t,req=>businessEnvelope(req.bid,{
 Title:'押镖对阵',Lines:['对手：玄剑宗 · 1胜1负 · 再胜可破冠'],Back:'escort',Ref:'',
 Buttons:[{Label:'查看玄剑宗',Action:'rivals',Target:23},{Label:'押镖榜',Action:'week1',Target:0}]
 }))
 const result=await app.runHandler(handler,app.events.groupMessage({platform:'qq-bot',text:'/宗门活动 押镖对阵'}))
 assert.ok(JSON.stringify(requests.at(-1)?.body).includes('"action":"matchups"'))
 const nodes=JSON.stringify(result.messages[0].nodes)
 for(const text of ['再胜可破冠','/宗门活动 宗门恩怨 23','/排行榜 宗门榜 押镖','/宗门活动 押镖战报'])assert.ok(nodes.includes(text),text)
})

test('协助请求沿用队伍申请和私聊授权入口',async t=>{
 const {app}=await gameFixture(t,req=>businessEnvelope(req.bid,{
 Title:'协助详情',Lines:['请求：队长 #1 · 组队护送'],Back:'requests',Ref:'',
 Buttons:[{Label:'申请入队',Action:'applyTeam',Target:127},{Label:'私聊确认',Action:'agree',Target:0}]
 }))
 const result=await app.runHandler(handler,app.events.groupMessage({platform:'qq-bot',text:'/宗门活动 协助详情 1'}))
 const nodes=JSON.stringify(result.messages[0].nodes)
 for(const text of ['/加入队伍 127','/宗门活动 同意协助','/宗门活动 宗门协助'])assert.ok(nodes.includes(text),text)
})

test('战利品和补给使用既有私聊入口，装备跳转不自算价格', async t => {
  const { app, requests } = await gameFixture(t, req =>
    businessEnvelope(req.bid, {
      Title: '宗门战利品', Lines: ['待领取：低级功法残页 ×2 · 精炼石 ×1'], Back: 'home',
      Buttons: [{ Label: '领取战利品', Action: 'claimLoot' }, { Label: '升级装备', Action: 'upgradeGear' },
        { Label: '攻擂补给', Action: 'supply' }, { Label: '战利品收藏', Action: 'trophies' }]
    })
  );
  for (const [name, action] of [['战利品', 'rewards'], ['攻擂补给', 'supply'], ['领取战利品', 'claimLoot'], ['战利品收藏', 'trophies']]) {
    const result = await app.runHandler(handler, app.events.privateMessage({ platform: 'qq-bot', text: '/宗门活动 ' + name }));
    const body = JSON.stringify(requests.at(-1)?.body);
    assert.ok(body.includes('"action":"' + action + '"') && body.includes('"private":true'));
    const nodes = JSON.stringify(result.messages[0].nodes);
    for (const command of ['/升级装备', '/宗门活动 领取战利品', '/宗门活动 攻擂补给', '/宗门活动 战利品收藏']) assert.ok(nodes.includes(command), command);
  }
});

test('宗门矿石按服务端实付展示，兼容旧装备回执', async () => {
  const { decodeUpgrade, upgradeBubble } = await import('../../src/response/equipment/upgrade/view');
  const blank = { ore: 0, stone: 0 };
  const plan = {
    mode: 'max', realm: '洞虚后期', limit: 27, steps: 1, count: 1, settled: true,
    items: [{ id: 123, name: '垂旒冠', from: 26, to: 27, fromPercent: 78, toPercent: 81,
      before: [0, 0, 0, 0, 100, 0], after: [0, 0, 0, 0, 101, 0] }],
    wallet: blank, cost: { ore: 73, stone: 40000 }, remaining: blank, next: blank, refund: blank, gap: blank,
    affordable: 0, baseOre: 0, totalOre: 0
  };
  assert.doesNotMatch(JSON.stringify(upgradeBubble(decodeUpgrade(plan))), /抵扣/);
  const lines = JSON.stringify(upgradeBubble(decodeUpgrade({ ...plan, oreCredit: { Applied: 7 } })));
  assert.match(lines, /宗门矿石精华 ×7/);
  assert.match(lines, /矿石精华 73/);
  assert.throws(() => decodeUpgrade({ ...plan, oreCredit: { Applied: -1 } }));
});

const samplePath = process.env.GR_SAMPLE_OUTPUT;
if (samplePath) {
  test('服务端宗门气泡样本可渲染，周榜仅切榜期，账单可进入综合榜', () => {
    const samples: Record<string, Parameters<typeof rivalryBubble>[0]> = JSON.parse(readFileSync(samplePath, 'utf8'));
    for (const [key, reply] of Object.entries(samples)) {
      assert.doesNotThrow(() => rivalryBubble(reply, true, '1'), key);
      const group = JSON.stringify(rivalryBubble(reply, false, '1'));

      assert.doesNotMatch(group, /今日：踢馆余|剩余：发车|次数：今日剩余|本周：救援|照料：本期|今日可协助|护镖：已守住|预估：|到账：/u, key);
    }
    const preview = (key: string, priv = false) => JSON.stringify(rivalryBubble(samples[key], priv, '1'));
    assert.match(preview('care', true), /照料完成.*灵粮.*返回/u);
    assert.doesNotMatch(preview('care', true), /投入灵粮|神兽对决|战利品/u);
    assert.doesNotMatch(preview('care'), /贡献|灵粮|本期照料|赐福/u);
    assert.match(preview('vote', true), /投票成功.*改投碧海青龙/u);
    assert.doesNotMatch(preview('vote'), /选择：|改投|碧海青龙|苍雷青龙/u);
    assert.doesNotMatch(preview('claimLoot'), /低级功法残页/u);
    for (const key of ['care', 'vote', 'claimLoot', 'guard', 'trim', 'inviteRing']) {
      assert.doesNotMatch(preview(key, true), /宗门活动 确认|r1_|分钟内有效/u, key);
    }
    assert.match(preview('personalGateList', true), /蓬莱 #3 · 个人场/u);
    assert.match(preview('personalGatePreview', true), /通关升至 2500/u);
    assert.match(preview('personalGatePreview'), /不夺旗、不计榜分与荣誉/u);
    assert.doesNotMatch(preview('personalGatePreview'), /仅切磋|无奖励|余 [0-9] 次/u);
    assert.match(preview('mandate'), /天下第一宗/u);
    assert.match(preview('mandate'), /灵石减免 30% · 已省 0 · 还可省 50000/u);
    assert.match(preview('mandate'), /选择商品/u);
    assert.match(preview('rankedGuild'), /踢馆通关 1 人 · 押镖 1 分 · 擂台 0 分/u);
    assert.match(preview('lampGap'), /需要 7，现有 0，还差 7/u);
    assert.match(preview('pendingCargo'), /独自出发/u);
    assert.doesNotMatch(preview('pendingCargo') + preview('privateCargo'), /天品 · 灵粮|神秘货物|保底/u);
    assert.match(preview('privateCargo', true), /天品 · 灵粮 12 · 保底 10/u);
    const current = JSON.stringify(rivalryBubble(samples.week4, false, '1'));
    const past = JSON.stringify(rivalryBubble(samples.prev4, false, '1'));
    const bill = JSON.stringify(rivalryBubble(samples.weeklyPay, true, '1'));
    assert.ok(current.includes('/排行榜 宗门榜 综合 上周') && !current.includes('/宗门活动 宗门灵晶'));
    assert.ok(past.includes('/排行榜 宗门榜 综合') && bill.includes('/排行榜 宗门榜 综合'));
    assert.doesNotMatch(current + past, /到账：|护援补差|本周：.*有效护援/);
  });
}

test('同门救援按车展示，真实翻页和救援按钮回传原编号', async t => {
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: '同门救援', List: 'helpList', Current: 1, Pages: 2, Count: 6,
    Lines: ['规则：抵达前可救一次', '个人：已守住 9 车', '求援：灵品 #42', '求援：天品 #78'],
    Back: 'escort', Ref: '',
    Buttons: [
      { Label: '组队协助', Action: 'requests', Target: 0 },
      { Label: '救援#42', Action: 'rescue', Target: 42 },
      { Label: '救援#78', Action: 'rescue', Target: 78 }
    ]
  }));
  const send = (text: string) => app.runHandler(handler, app.events.groupMessage({ platform: 'qq-bot', text }));
  const run = await send('/宗门活动 同门救援');
  const nodes = JSON.stringify(run.messages[0].nodes);

  assert.doesNotMatch(nodes, /已守住 9/u);
  for (const cmd of ['/宗门活动 同门救援 2', '/宗门活动 救援 78']) {
    assert.ok(nodes.includes(cmd), cmd);
    await send(cmd);
  }
  assert.match(JSON.stringify(requests[1].body), /"target":2/u);
  assert.match(JSON.stringify(requests[2].body), /"target":78/u);
  assert.match(JSON.stringify(requests[2].body), /"private":false/u);
});

test('旧版子页在群聊隐藏个人进度并保留本次消耗和返回', async t => {
  const { app } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: '宗门押镖', Lines: ['剩余：发车 2/2', '次数：本次扣 1 次，余 1 次', '队员：#31 · 今日可协助 2 次'],
    Back: 'home', Buttons: [], Ref: ''
  }));
  const data = { platform: 'qq-bot', text: '/宗门活动 押镖' };
  const group = await app.runHandler(handler, app.events.groupMessage(data));
  const dm = await app.runHandler(handler, app.events.privateMessage(data));
  const publicNodes = JSON.stringify(group.messages[0].nodes);

  assert.doesNotMatch(publicNodes, /发车 2|余 1 次|今日可协助/u);
  assert.match(publicNodes, /本次扣 1 次/u);
  assert.doesNotMatch(publicNodes, /宗门活动 确认|r1_/u);
  assert.ok(publicNodes.includes('返回') && !publicNodes.includes('取消并返回'));
  assert.match(JSON.stringify(dm.messages[0].nodes), /剩余：发车 2/u);
});

test('私聊回执和确认卡不会因群聊转发而暴露内容或凭据', async t => {
  for (const [title, entry] of [['供养材料', '供养'], ['战旗收藏', '战旗收藏'], ['神兽异色', '神兽异色'], ['我的战绩', '我的战绩']]) {
    const { app } = await gameFixture(t, req => businessEnvelope(req.bid, {
      Title: title, Back: 'home', Lines: ['费用：500 灵晶 · 持有 10000'], Buttons: [], Ref: ref
    }));
    const result = await app.runHandler(handler, app.events.groupMessage({ text: '/宗门活动 ' + entry, platform: 'qq-bot' }));
    const nodes = JSON.stringify(result.messages[0].nodes);

    assert.ok(nodes.includes('私聊机器人发送：/宗门活动 ' + entry));
    assert.doesNotMatch(nodes, /10000|r1_|确认 /u);
  }
});

if (samplePath) {
  test('服务端样例经 QQ 处理器生成救援、照料和周奖按钮，群内不展示账单', async t => {
    const samples: Record<string, Parameters<typeof rivalryBubble>[0]> = JSON.parse(readFileSync(samplePath, 'utf8'));
    let current = samples.helpList;
    const { app } = await gameFixture(t, req => businessEnvelope(req.bid,
      current.Ref && JSON.stringify(req.body).includes(current.Ref)
        ? { ...current, Ref: '', Title: '结算回执', Lines: ['结果：已结算'], Buttons: [] }
        : current));
    const send = async (key: string, text: string, dm = false) => {
      current = samples[key];
      const msg = { platform: 'qq-bot', text };
      const run = await app.runHandler(handler, dm ? app.events.privateMessage(msg) : app.events.groupMessage(msg));

      assert.deepEqual(run.errors, []);
      return JSON.stringify(run.messages[0].nodes);
    };
    for (const dm of [false, true]) {
      const home = await send('defend', '/宗门活动 山门布防', dm);
      assert.match(home, /守馆：.*选择弟子.*第1关：#3.*优先#3.*第2关：#1.*优先#1/u);
      assert.ok(home.includes('/宗门活动 调整布防 1'));
      const choices = await send('guardList', '/宗门活动 选择弟子', dm);
      assert.match(choices, /选择守馆弟子.*选#1.*选#3/u);
      assert.ok(choices.includes('/宗门活动 山门布防'));
      const preview = await send('guard', '/宗门活动 调整布防 1', dm);
      assert.match(preview, /守馆已调整.*阵容不变.*优先1.*返回/u);
      assert.ok(preview.includes('/宗门活动 山门布防'));
      assert.doesNotMatch(preview, /继续调整|恢复默认/u);
      assert.doesNotMatch(preview, /确认|r1_|取消并返回/u);
    }
    const gate = await send('gate', '/宗门活动 挑战山门 2');
    assert.match(gate, /结算回执.*已结算/u);
    assert.doesNotMatch(gate, /宗门活动 确认|r1_/u);
    const loot = await send('claimLoot', '/宗门活动 领取战利品', true);
    assert.match(loot, /战利品已入袋/u);
    assert.doesNotMatch(loot, /宗门活动 确认|r1_/u);
    const kick = await send('kick', '/宗门活动 踢馆');
    assert.match(kick, /推荐对手.*我的山门.*返回/u);
    assert.ok(!kick.includes('旗鼓相当'));
    const list = await send('helpList', '/宗门活动 同门救援');
    const target = list.match(/\/宗门活动 救援 [0-9]+/u)?.[0];

    assert.ok(target);
    const rescue = await send('rescue', target);

    assert.match(rescue, /结算回执.*已结算/u);
    assert.doesNotMatch(rescue, /宗门活动 确认|r1_/u);
    assert.doesNotMatch(rescue, /剩余 [0-9]+ 次/u);
    const beast = await send('beast', '/宗门活动 镇宗神兽');

    assert.ok(beast.includes('/宗门活动 照料'));
    assert.ok(beast.includes('/宗门活动 神兽属性'));
    assert.ok(beast.includes('/宗门活动 血脉图鉴'));
    for (const dm of [true, false]) {
      const stats = await send('beastStats', '/宗门活动 神兽属性', dm);
      assert.match(stats, /法攻.*法防.*暴击.*闪避.*苍雷破/u);
      const book = await send('beastBook', '/宗门活动 血脉图鉴', dm);
      assert.ok(book.includes('/宗门活动 血脉图鉴 6'));
      const ballot = await send('evolve', '/宗门活动 神兽进化', dm);
      assert.match(ballot, /苍雷青龙.*九霄雷劫.*碧海青龙.*沧海龙鳞/u);
      assert.ok(ballot.includes('/宗门活动 进化投票 2'));
      const phoenix = await send('phoenix', '/宗门活动 神兽属性', dm);
      assert.match(phoenix, /浴火涅槃.*最多容许溢出/u);
      assert.doesNotMatch(phoenix, /宗门活动 (血脉重选|神兽对决|神兽进化)/u);
      const fox = await send('foxBook', '/宗门活动 血脉图鉴 6', dm);
      assert.match(fox, /焰尾灵狐.*狐火追魂.*月影灵狐.*镜花水月/u);
      const menu = await send('rebreed', '/宗门活动 血脉重选', dm);
      assert.ok(menu.includes('/宗门活动 血脉重选 3'));
      const reset = await send('rebreedPreview', '/宗门活动 血脉重选 1', dm);
      assert.match(reset, /结算回执.*已结算/u);
      assert.doesNotMatch(reset, /宗门活动 确认|r1_/u);
    }
    assert.doesNotMatch(beast, /本期 [0-9]+\/4/u);
    const group = await send('weeklyPay', '/宗门活动 宗门灵晶');
    const bill = await send('weeklyPay', '/宗门活动 宗门灵晶', true);

    assert.match(group, /私聊机器人发送/u);
    assert.doesNotMatch(group, /有效护援|明细：|全宗：/u);
    assert.match(bill, /全宗：/u);
    assert.ok(bill.includes('/排行榜 宗门榜 综合'));
  });
}

test('群聊隐藏收藏、待发货物、个人选票和次数，保留全宗进度与操作入口', () => {
  const render = (Title: string, Lines: string[], priv = false) =>
    JSON.stringify(rivalryBubble({ Title, Lines, Current: 0, Pages: 0, Count: 0, Ref: '', Back: 'home',
      Buttons: [{ Label: '独自出发', Action: 'depart', Target: 0 }] }, priv, '31'));
  for (const title of ['战旗纹样', '赠礼印记']) {
    assert.doesNotMatch(render(title, ['未收集：云纹']), /未收集|独自出发/u);
    assert.ok(render(title, []).includes('/宗门活动 ' + title));
    assert.match(render(title, ['未收集：云纹'], true), /云纹/u);
  }
  for (const title of ['定向游历', '残篇已录', '同心庆典']) {
    assert.match(render(title, ['进度：需要 7，现有 3，还差 4']), /还差 4/u);
    assert.match(render(title, ['全宗进度：赤霞谷 2\/3']), /赤霞谷/u);
  }
  const preview = render('宗门押镖', ['镖车：天品 · 灵粮 12 · 保底 10', '货物：矿石抵扣 5 份', '奇遇：附带神秘货物']);
  assert.doesNotMatch(preview, /天品|矿石|神秘/u);
  assert.match(preview, /独自出发/u);
  assert.doesNotMatch(render('镖车出发', ['品质：天品', '预计：灵粮 10～12', '货物：抵扣']), /天品|灵粮|抵扣/u);
  assert.doesNotMatch(render('天下擂台', ['状态：今日次数已用完', '对阵：今日攻擂已用完']), /用完/u);
  assert.doesNotMatch(render('投票成功', ['选择：青龙']), /青龙/u);
  const ballot = render('神兽进化', ['青龙：攻击 +12 · 2 票', '投给：青龙']);
  assert.match(ballot, /2 票/u);
  assert.doesNotMatch(ballot, /投给/u);
});

test('宗门经营只保留到货操作与返回，保留目录编号', async t => {
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: '宗门经营', Lines: ['荣誉：天下第一宗', '战阵：灵石减免 30% · 已省 0 · 还可省 50000'],
    Back: 'dashboard', Ref: '', Buttons: [
      { Label: '选择商品', Action: 'supplyList', Target: 0 },
      { Label: '宗门商店', Action: 'guildShop', Target: 0 },
      { Label: '宗门战备', Action: 'training', Target: 0 }
    ]
  }));
  const send = (text: string) => app.runHandler(handler, app.events.groupMessage({ platform: 'qq-bot', text }));
  const reply = await send('/宗门活动 宗门经营');
  const nodes = JSON.stringify(reply.messages[0].nodes);
  assert.doesNotMatch(nodes, /宗门商店|宗门战备/u);
  for (const cmd of ['/宗门活动 到货商品', '/宗门活动 宗门动态']) {
    assert.ok(nodes.includes(cmd), cmd);
  }
  await send('/宗门活动 到货商品 2');
  await send('/宗门活动 指定到货 86');
  await send('/宗门活动 撤销指定');
  for (const [i, action] of ['mandate', 'supplyList', 'setSupply', 'clearSupply'].entries()) {
    assert.ok(JSON.stringify(requests[i].body).includes('"action":"' + action + '"'));
  }
  assert.match(JSON.stringify(requests[2].body), /"target":86/u);
  const raw = { Title: '宗门经营', Lines: ['个人：本周还可减免 1 次', '荣誉：天下第一宗'], Current: 0, Pages: 0, Count: 0, Buttons: null, Back: 'dashboard', Ref: '' };
  assert.doesNotMatch(JSON.stringify(rivalryBubble(raw, false, '1')), /本周还可减免/u);
  assert.match(JSON.stringify(rivalryBubble(raw, true, '1')), /本周还可减免/u);
});

test('踢馆按目标、榜单与推荐、山门与返回分行', () => {
  for (const priv of [false, true]) {
    for (const count of [0, 1, 2, 3]) {
      const gates = Array.from({ length: count }, (_, i) => ({ Label: '看第' + (i + 1) + '宗', Action: 'gate', Target: i + 1 }));
      const page = { Title: '宗门踢馆', Lines: ['目标：连闯三关'], Current: 0, Pages: 0, Count: 0, Ref: '', Back: 'home',
        Buttons: [...gates, { Label: '破阵榜', Action: 'breaks', Target: 0 }, { Label: '旗鼓相当', Action: 'peers', Target: 0 },
          { Label: '我的山门', Action: 'defend', Target: 0 }, { Label: '看交锋', Action: 'news', Target: 0 }] };
      const view = rivalryBubble(page, priv, '1');
      const rows = view.sections.map(row => row.actions?.map(button => button.label));
      assert.deepEqual(rows, [...(count ? [gates.map(g => g.Label)] : []), ['破阵榜', '推荐对手']]);
      assert.deepEqual(view.footer?.flat().map(button => button.label), ['我的山门', '返回']);
      assert.equal(view.footer?.flat()[0].command, '/宗门活动 山门布防');
      assert.equal(view.sections.at(-1)?.actions?.[1].command, '/宗门活动 推荐对手');
      assert.equal(rivalryBubble({ ...page, Title: '旗鼓相当', Buttons: [] }, priv, '1').title, '推荐对手');
    }
  }
});

test('神兽候选按宗门逐行对应切磋按钮，禁止把练习提示当作目标', () => {
  const targets = [101, 105, 108, 122, 139];
  const page = {
    Title: '神兽对决', Lines: ['匹配：全宗共用今日对手', ...targets.map(id => '对手：宗门' + id), '状态：今日首战已用，再战仅练习'],
    Current: 0, Pages: 0, Count: 0, Ref: '', Back: 'beast',
    Buttons: targets.map(id => ({ Label: '宗门' + id, Action: 'spar', Target: id }))
  };

  for (const dm of [false, true]) {
    const view = rivalryBubble(page, dm, '1');

    assert.deepEqual(view.sections.slice(1, 6).map(row => row.lineActions?.[0]?.[0]?.command), targets.map(id => '/宗门活动 切磋 ' + id));
    assert.equal(view.sections.at(-1)?.actions?.length, 0);
    assert.equal(view.footer?.flat()[0].command, '/宗门活动 镇宗神兽');
  }
});

test('调整布防省略编号打开选人，明确指定零才恢复默认', async t => {
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: '我的山门', Lines: ['状态：自动布防'], Back: 'kick', Buttons: [], Ref: ''
  }));
  for (const text of ['/宗门活动 调整布防', '/宗门活动 调整布防 0']) {
    await app.runHandler(handler, app.events.groupMessage({ platform: 'qq-bot', text }));
  }
  assert.match(JSON.stringify(requests[0].body), /"action":"guardList"/u);
  assert.match(JSON.stringify(requests[1].body), /"action":"guard"/u);
  assert.match(JSON.stringify(requests[1].body), /"target":0/u);
});

test('擂台按擂名匹配请战和接手，保留第一擂零编号与邀请编号', () => {
  const view = rivalryBubble({
    Title: '天下擂台', Lines: ['规则：守擂', '天下第一擂：空擂', '状态：可攻擂', '群雄擂：青云宗', '对阵：今日交锋'],
    Back: 'home', Ref: '', Current: 0, Pages: 0, Count: 0,
    Buttons: [
      { Label: '擂台对阵', Action: 'arenaPairs', Target: 0 },
      { Label: '看天下第一擂', Action: 'arena', Target: 0 },
      { Label: '接手天下第一擂', Action: 'answerRing', Target: 77 },
      { Label: '看群雄擂', Action: 'arena', Target: 2 },
      { Label: '请战群雄擂', Action: 'inviteRing', Target: 2 },
      { Label: '战绩与助威', Action: 'hall', Target: 0 }
    ]
  }, false, '1');
  assert.deepEqual(view.sections[1].actions?.map(b => b.command), ['/宗门活动 攻擂', '/宗门活动 接手攻擂 77']);
  assert.deepEqual(view.sections[2].actions?.map(b => b.command), ['/宗门活动 攻擂 2', '/宗门活动 发起请战 2']);
  assert.deepEqual(view.sections[3].actions?.map(b => b.label), ['擂台对阵', '战绩与助威']);
  assert.ok([...view.sections.flatMap(s => s.actions ?? []), ...view.footer!.flat()].every(b => b.autoEnter === false));
});

test('镖车按钮按车号配对，缺少组队入口不串车', () => {
  const view = rivalryBubble({
    Title: '天下镖行', Lines: ['镖车：青云 #21', '镖旗：青龙', '镖车：玄剑 #22', '单人：势均力敌'],
    Back: 'escort', Ref: '', Current: 0, Pages: 0, Count: 0,
    Buttons: [
      { Label: '独自拦#22', Action: 'rob', Target: 22 },
      { Label: '独自拦#21', Action: 'rob', Target: 21 },
      { Label: '组队拦#22', Action: 'teamrob', Target: 22 }
    ]
  }, true, '1');
  assert.deepEqual(view.sections.map(s => s.actions?.map(b => b.label)), [['独自拦#21'], ['独自拦#22', '组队拦#22']]);
});

test('免费照料与投粮分开，群聊隐藏个人消耗与库存', () => {
  const page = { Title: '镇宗神兽', Lines: ['神兽：青龙'], Back: 'home', Ref: '', Current: 0, Pages: 0, Count: 0,
    Buttons: [{ Label: '免费照料', Action: 'care', Target: 0 }] };
  const view = rivalryBubble(page, false, '1');
  assert.deepEqual(view.sections[0].actions, [{ label: '免费照料', command: '/宗门活动 照料', autoEnter: false }]);
  const done = { ...page, Title: '投入成功', Lines: ['成长：10', '投粮：投入 2 份 · 剩余 38 份'], Buttons: [] };
  assert.doesNotMatch(JSON.stringify(rivalryBubble(done, false, '1')), /剩余 38/u);
  assert.match(JSON.stringify(rivalryBubble(done, true, '1')), /剩余 38/u);
});

test('押镖的追镖与对阵只在战报，组队协助只在救援，返回对应上级', () => {
  const render = (Title: string, Back: string, keys: string[]) => rivalryBubble({
    Title, Back, Ref: '', Current: 0, Pages: 0, Count: 0, Lines: ['规则：测试'],
    Buttons: keys.map(Action => ({ Label: Action, Action, Target: 0 }))
  }, true, '1');
  const labels = (v: ReturnType<typeof render>) => v.sections.flatMap(s => s.actions?.map(b => b.label) ?? []);

  assert.deepEqual(labels(render('宗门押镖', 'home', ['cars', 'helpList', 'escortLog', 'pursuit'])), ['cars', 'helpList', 'escortLog']);
  assert.deepEqual(labels(render('天下镖行', 'escort', ['cars', 'requests', 'matchups', 'pursuit'])), ['cars']);
  assert.deepEqual(labels(render('押镖战报', 'escort', ['pursuit', 'matchups', 'pursuit', 'records', 'flags'])), ['pursuit', 'matchups']);
  const help = render('同门救援', 'escort', ['requests']);
  assert.deepEqual(labels(help), []);
  assert.deepEqual(help.sections[0].lineActions?.[0], [
    { label: 'requests', command: '/宗门活动 宗门协助', autoEnter: false }
  ]);
  assert.equal(render('宗门协助', 'escort', ['helpList']).footer?.flat()[0].command, '/宗门活动 同门救援');
  assert.equal(render('宗门协助', 'requests', ['team']).footer?.flat()[0].command, '/宗门活动 宗门协助');
  assert.equal(render('复仇追镖', 'escort', []).footer?.flat()[0].command, '/宗门活动 押镖战报');
});

test('神兽主页保留供养、对决与重选，子页和回执不重复入口', () => {
  const render = (Title: string, actions: string[]) => rivalryBubble({
    Title, Back: 'beast', Ref: '', Current: 0, Pages: 0, Count: 0, Lines: ['神兽：青龙'],
    Buttons: actions.map(Action => ({ Label: Action, Action, Target: 0 }))
  }, true, '1').sections.flatMap(s => s.actions?.map(b => b.label) ?? []);

  assert.deepEqual(render('镇宗神兽', ['feed', 'duel', 'rebreed', 'memories']), ['feed', 'duel', 'rebreed']);
  assert.deepEqual(render('成长记忆', ['journey', 'skin', 'evolve', 'album', 'weeklyPay']), ['journey', 'skin']);
  assert.deepEqual(render('照料完成', ['feed', 'duel', 'rewards']), []);
  assert.deepEqual(render('神兽属性', ['duel', 'evolve', 'beastBook', 'rebreed']), []);
});

test('神兽详情、成长供养和照料紧随对应文本，群聊隐藏进度后仍能免费照料', async t => {
  const { app } = await gameFixture(t, req => businessEnvelope(req.bid, {
    Title: '镇宗神兽', Lines: ['神兽：青龙 · 灵兽', '成长：9000 / 15000', '照料：本期 1/4 天', '今日：免费照料得 5 灵粮'],
    Back: 'home', Ref: '', Buttons: [
      { Label: '免费照料', Action: 'care', Target: 0 },
      { Label: '供养', Action: 'feed', Target: 0 },
      { Label: '神兽详情', Action: 'memories', Target: 0 }
    ]
  }));
  for (const dm of [false, true]) {
    const input = { platform: 'qq-bot', text: '/宗门活动 镇宗神兽' };
    const run = await app.runHandler(handler, dm ? app.events.privateMessage(input) : app.events.groupMessage(input));
    assert.deepEqual(run.errors, []);
    const text = JSON.stringify(run.messages[0].nodes);
    assert.ok(text.includes('"value":"神兽：青龙 · 灵兽"},{"type":"MD.button","value":"‹神兽详情›"'));
    assert.ok(text.includes('"value":"成长：9000 / 15000"},{"type":"MD.button","value":"‹供养›"'));
    assert.equal(text.split('/宗门活动 成长记忆').length, 2);
    assert.equal(text.split('/宗门活动 照料').length, 2);
    assert.equal(text.includes('本期 1/4 天'), dm);
    const care = dm ? '照料：本期 1/4 天' : '今日：免费照料得 5 灵粮';
    assert.ok(text.includes(care + '"},{"type":"MD.button","value":"‹免费照料›"'));
    assert.doesNotMatch(text, /"autoEnter":true/u);
  }
});

for (const [command, title] of [
  ['指定到货 1', '已指定到货'],
  ['挑战山门 1', '踢馆战报'],
  ['独自出发', '镖车出发'],
  ['攻擂 1', '天下擂台'],
  ['灵石供养', '供养完成']
]) {
  test(command + ' 只回复最终结算', async t => {
    const { app, requests } = await gameFixture(t, req => {
      const finished = JSON.stringify(req.body).includes(ref);
      return businessEnvelope(req.bid, {
        Title: finished ? title : '预览', Lines: [finished ? '结果：本次结算' : '消耗：一次'],
        Back: 'home', Buttons: [], Ref: finished ? '' : ref
      });
    });
    const run = await app.runHandler(handler, app.events.privateMessage({ text: '/宗门活动 ' + command, platform: 'qq-bot' }));
    assert.deepEqual(run.errors, []);
    assert.equal(requests.length, 2);
    assert.equal(run.messages.length, 1);
    const nodes = JSON.stringify(run.messages[0].nodes);
    assert.ok(nodes.includes(title));
    assert.doesNotMatch(nodes, /预览|宗门活动 确认|r1_/u);
  });
}
