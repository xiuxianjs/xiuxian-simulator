import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { Format, ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { startFeatureVisibility } from '../../src/utils/featureVisibility';
import { useMessage } from '../../src/utils/useMessage';
import { FormatGui, createQuoteMarkdown } from '../../src/utils/messageHelper';
import { requestRobotBusiness } from '../../src/api/bot/robot-business';
import { presentationAccessFor } from '../../src/api/bot/presentation-access-state';
import { showOnboarding, onboardingContent } from '../../src/response/onboarding/context';
import type { TianshuContent } from '../../src/api/bot/tianshu-content';
import tianshu from '../../src/response/tianshu/res';
import help from '../../src/response/help';
import activity from '../../src/response/activity/res';
import { notificationNavigationData } from '../../src/notification/presentation';
import { deliverNotification } from '../../src/notification/delivery';
import type { GameEvent } from '../../src/types/event';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });
const definitions = [
  ['help', '天书', 0], ['profile', '个人资料', 0], ['maintenance', '已有记录清理', 0],
  ['account', '账号安全', 0], ['storyline', '主线', 1], ['friends', '好友', 2], ['alchemy', '炼丹师', 9], ['tower-shop', '积分商店', 13]
] as const;
const commands = { '天书': 'help', '我的境界': 'profile', '我': 'profile', '飞信解除': 'maintenance', '继续引导': 'account', '退出引导': 'account', '主线挑战': 'storyline', '我的好友': 'friends', '加入炼丹师': 'alchemy', '商店': 'help', '商店 积分': 'tower-shop' };
const catalog = (level: number) => ({
  gateVersion: 1, commandFeatures: commands, intro: '真实门槛目录', realmUnlocks: [], notes: [],
  featureCatalog: [{ stageLevel: 0, stageName: '功能目录', features: definitions.map(([id, name, minimum]) => ({ id, name, description: `${name}说明`, realm: minimum ? `境界${minimum}` : '无境界限制', realmReached: level >= minimum, visible: level >= minimum, conditions: [] })) }]
});
const activate = (app: Awaited<ReturnType<typeof gameFixture>>['app']) => app.invoke(app.events.groupMessage(), startFeatureVisibility);
const assertDelivered = (result: Awaited<ReturnType<Awaited<ReturnType<typeof gameFixture>>['app']['invoke']>>) => {
  assert.ok(result.messages.length > 0);
  for (const message of result.messages) assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
};

for (const privateChat of [false, true]) {
  test(`公共导航过滤内联、引用、键盘、文字入口并保持原始消息 private=${privateChat}`, async t => {
    const { app, requests } = await gameFixture(t, request => catalog(request.bid === 'advanced' ? 9 : 0));
    await activate(app);
    const makeEvent = (userId: string) => privateChat ? app.events.privateMessage({ userId, platform: 'qq-bot' }) : app.events.groupMessage({ userId, platform: 'qq-bot' });
    const quote = app.run(() => createQuoteMarkdown(['本人资产仍可查看'], [{ label: '好友', command: '/我的好友' }, { label: '解除', command: '/飞信解除 2' }]));
    const md = Format.createMarkdown().addBlockquote(quote).addText('入口：/加入炼丹师').addNewline().addText('帮助链接：https://example.com/help');
    const bubble = app.run(() => FormatGui({ content: md, footer: [{ label: '好友', command: '/我的好友' }], keyboard: [[{ label: '加入', command: '/加入炼丹师' }, { label: '商店积分', command: '/商店 积分' }]], bar: false }));
    const original = JSON.stringify(bubble.format.value);
    const low = await app.invoke(makeEvent('new'), async () => {
      await useMessage(undefined, 'navigation')[0].send(bubble);
      await useMessage(undefined, 'navigation')[0].send(bubble.format.value);
    });
    assertDelivered(low);
    for (const message of low.messages) {
      const view = inspectMessage(message.nodes);
      assert.deepEqual(view.commands, ['/飞信解除 2']);
      assert.match(view.text, /本人资产仍可查看/);
      assert.match(view.text, /https:\/\/example.com\/help/);
      assert.doesNotMatch(view.text, /加入炼丹师/);
    }
    assert.equal(requests.filter(request => request.bid === 'new').length, 1, 'same event shares one access read');
    const high = await app.invoke(makeEvent('advanced'), () => useMessage(undefined, 'navigation')[0].send(bubble));
    assertDelivered(high);
    const highCommands = inspectMessage(high.messages[0].nodes).commands;
    assert.ok(highCommands.includes('/我的好友'));
    assert.ok(highCommands.includes('/加入炼丹师'));
    assert.ok(!highCommands.includes('/商店 积分'), 'longest alias wins over zero-gate shop');
    assert.equal(JSON.stringify(bubble.format.value), original, 'no mutation of quote/template across users');
    assert.equal(requests.filter(request => request.bid === '').length, 1, 'rules loaded once without fabricated identity');
  });
}

test('突破写请求后，同一事件的下一条气泡立即刷新开放状态', async t => {
  let level = 1;
  let activeEvent: object & { UserId?: string };
  const { app, requests } = await gameFixture(t, request => {
    if (request.path.includes('/business/')) {
      // An interim send observed the pre-commit realm while the write was pending.
      void presentationAccessFor(activeEvent, () => Promise.resolve({ profile: true, friends: false }));
      level = 2;
      return businessEnvelope(request.bid, {});
    }
    return catalog(request.bid ? level : 0);
  });
  await activate(app);
  const event = app.events.privateMessage({ userId: 'new', platform: 'qq-bot', text: '/突破' });
  activeEvent = event;
  const result = await app.invoke(event, async () => {
    const bubble = app.run(() => FormatGui({ footer: [{ label: '好友', command: '/我的好友' }], content: Format.createMarkdown().addText('成长状态'), bar: false }));
    await useMessage(undefined, 'navigation')[0].send(bubble);
    await requestRobotBusiness(event as GameEvent, 'realm.breakthrough', {}, () => ({}));
    await useMessage(undefined, 'navigation')[0].send(bubble);
  });
  assertDelivered(result);
  assert.ok(!inspectMessage(result.messages[0].nodes).commands.includes('/我的好友'));
  assert.ok(inspectMessage(result.messages[1].nodes).commands.includes('/我的好友'));
  assert.equal(requests.filter(request => request.path.startsWith('/api/v1/content/tianshu') && request.bid).length, 2);
});

test('教学回执保留服务端给出的所有动作', async t => {
  const { app } = await gameFixture(t, request => catalog(request.bid ? 1 : 0));
  await app.mount({ responseContent: onboardingContent });
  await activate(app);
  const event = app.events.privateMessage({ userId: 'new', platform: 'qq-bot', text: '/继续引导' });
  const result = await app.invoke(event, () => showOnboarding(event as GameEvent, {
    status: 'active', phase: 'explore', version: 7, title: '宋玉 · 主线', lines: ['先挑战首章'], feedback: [],
    actions: [{ label: '挑战', command: '/主线挑战 1-1' }, { label: '未开放', command: '/加入炼丹师' }]
  }));
  assertDelivered(result);
  const raw = JSON.stringify(result.messages[0].nodes);
  assert.match(raw, /主线挑战 1-1/);
  assert.match(raw, /加入炼丹师/);
  assert.doesNotMatch(raw, /ob7.0/);
  assert.doesNotMatch(raw, /"userIds"/);
  assert.match(raw, /"autoEnter":true/);
});

test('天书下一境界预告不受普通菜单过滤影响', async t => {
  const full: TianshuContent = catalog(13);
  const alchemy = { ...full.featureCatalog![0].features[6], realm: '筑基中期', realmReached: false, visible: false };
  full.featureCatalog = [
    { ...full.featureCatalog![0], features: full.featureCatalog![0].features.filter(feature => feature.id !== 'alchemy') },
    { stageLevel: 2, stageName: '筑基', features: [alchemy] }
  ];
  full.currentStage = { stageLevel: 2, stageName: '筑基', realmName: '筑基初期', unlocks: [] };
  full.upcoming = { realm: '筑基中期', features: ['炼丹师'] };
  const { app } = await gameFixture(t, request => request.path.includes('/business/') ? businessEnvelope(request.bid, full) : full);
  await activate(app);
  for (const text of ['/天书', '/天书 筑基']) {
    const result = await app.runHandler(tianshu, app.events.privateMessage({ userId: 'new', text, platform: 'qq-bot' }));
    assertDelivered(result);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, /筑基中期/);
    assert.match(view.text, /炼丹师/);
    assert.ok(!view.commands.includes('/加入炼丹师'));
    assert.ok(view.commands.includes('/天书 目录'));
  }
});

test('规则不可用时不泄露任何未确认入口，仍保留错误正文', async t => {
  const { app } = await gameFixture(t, () => ({ code: 'UNAVAILABLE', message: '离线' }), 503);
  const result = await app.invoke(app.events.privateMessage({ platform: 'qq-bot' }), async () => {
    await assert.rejects(startFeatureVisibility);
    await useMessage(undefined, 'navigation')[0].send(FormatGui({ content: Format.createMarkdown().addText('请稍后重试'), footer: [{ label: '炼丹', command: '/加入炼丹师' }], bar: false }));
  });
  assertDelivered(result);
  assert.match(inspectMessage(result.messages[0].nodes).text, /请稍后重试/);
  assert.deepEqual(inspectMessage(result.messages[0].nodes).commands, []);
});

test('原生 content 键盘与文字入口也遵守同一规则，链接保留', async t => {
  const { app } = await gameFixture(t, () => catalog(0));
  await activate(app);
  const result = await app.invoke(app.events.privateMessage({ userId: 'new', platform: 'qq-bot' }), () => useMessage(undefined, 'navigation')[0].send({
    content: {
      text: '入口：/加入炼丹师\n当前角色状态',
      keyboard: { rows: [[
        { id: 'alchemy', label: '炼丹', action: { type: 'command', data: '/加入炼丹师' } },
        { id: 'tianshu', label: '天书', action: { type: 'command', data: '/天书' } },
        { id: 'site', label: '网站', action: { type: 'link', data: 'https://example.com' } }
      ]] }
    }
  }));
  assertDelivered(result);
  const raw = JSON.stringify(result.actions);
  assert.doesNotMatch(raw, /加入炼丹师/);
  assert.match(raw, /天书/);
  assert.match(raw, /https:\/\/example.com/);
  assert.match(raw, /当前角色状态/);
});

test('个人状态读取失败仅保留启动确认的零门槛入口', async t => {
  const { app } = await gameFixture(t, request => request.bid ? { invalid: true } : catalog(0));
  await activate(app);
  const result = await app.invoke(app.events.privateMessage({ userId: 'new', platform: 'qq-bot' }), () => useMessage(undefined, 'navigation')[0].send(FormatGui({
    content: Format.createMarkdown().addText('当前状态'), footer: [{ label: '天书', command: '/天书' }, { label: '好友', command: '/我的好友' }], bar: false
  })));
  assertDelivered(result);
  assert.deepEqual(inspectMessage(result.messages[0].nodes).commands, ['/天书']);
});

test('活动大厅隐藏未解锁玩法，并兼容旧时空活动门槛', async t => {
  const full: TianshuContent = catalog(0);
  full.commandFeatures = { ...full.commandFeatures, '成就': 'profile', '位面活动': 'profile', '我的活动': 'help', '个人活动': 'help', '宗门活动': 'help', '通天塔': 'alchemy', '妖塔': 'alchemy' };
  const { app } = await gameFixture(t, request => request.path.includes('/business/') ? businessEnvelope(request.bid, {
    limitedEvent: { activeCount: 0 }, guildCompetition: { phase: 'INACTIVE' },
    guildSecretRealmWar: { phase: 'INACTIVE', activeStartAt: '', activeEndAt: '', maxAttackPerWeek: 0, remainingAttackCount: 0 },
    access: { hasGuild: false, canAccessOverseasIsland: false }, newcomerVisible: false, giftCodesVisible: false, planeActivityVisible: true
  }) : full);
  await activate(app);
  const result = await app.runHandler(activity, app.events.privateMessage({ userId: 'new', text: '/我的活动', platform: 'qq-bot' }));
  assertDelivered(result);
  const view = inspectMessage(result.messages[0].nodes);
  assert.ok(view.commands.includes('/成就'));
  assert.ok(view.commands.includes('/半月活动'));
  assert.match(view.text, /半月活动/);
  assert.ok(view.commands.includes('/时空活动'));
  assert.match(view.text, /时空任务/);
  assert.ok(!view.commands.includes('/位面活动'));
  assert.doesNotMatch(view.text, /通天塔|镇妖塔|登塔闯关|逐层镇妖/);

  const group = await app.runHandler(activity, app.events.groupMessage({ userId: 'new', text: '/我的活动', platform: 'qq-bot' }));
  assertDelivered(group);
  assert.ok(inspectMessage(group.messages[0].nodes).commands.includes('/半月活动'));

  const guild = await app.runHandler(activity, app.events.privateMessage({ userId: 'new', text: '/宗门活动', platform: 'qq-bot' }));
  assertDelivered(guild);
  assert.ok(!inspectMessage(guild.messages[0].nodes).commands.includes('/半月活动'));
});

test('主动通知保留业务按钮，仅按收件人过滤公共导航', async t => {
  const { app } = await gameFixture(t, request => catalog(request.bid === 'owner' ? 0 : 9));
  await activate(app);
  const content = app.run(() => Format.createMarkdown().addBlockquote(createQuoteMarkdown(['本人已有记录'], [
    { label: '好友', command: '/我的好友' }, { label: '清理', command: '/飞信解除 2' }
  ])));
  const result = await app.invoke(app.events.privateMessage({ userId: 'sender', platform: 'qq-bot' }), async () => {
    const delivery = await deliverNotification({ recipientBid: 'owner', privateTarget: { platform: 'qq-bot', scope: 'c2c', targetId: 'owner' }, enabled: true, data: notificationNavigationData(Format.create().addMarkdown(content).value) }, {
      read: async () => null,
      send: async (_target, data) => { await useMessage()[0].send(data); },
      refreshAfterFailure: async () => null,
      recordFailure: async () => {}
    });
    assert.equal(delivery.route, 'private');
  });
  assertDelivered(result);
  const view = inspectMessage(result.messages[0].nodes);
  assert.match(view.text, /本人已有记录/);
  assert.deepEqual(view.commands, ['/我的好友', '/飞信解除 2']);
});

for (const privateChat of [false, true]) {
  test(`混合气泡仅过滤默认导航，同名业务按钮和正文保留 private=${privateChat}`, async t => {
    const { app, requests } = await gameFixture(t, () => catalog(0));
    await activate(app);
    const args = { userId: 'new', platform: 'qq-bot' };
    const event = privateChat ? app.events.privateMessage(args) : app.events.groupMessage(args);
    const result = await app.invoke(event, async () => {
      const md = Format.createMarkdown().addText('操作：/加入炼丹师').addBlockquote(
        createQuoteMarkdown(['保留确认'], [{ label: '确认', command: '/商店 积分 r1_a' }])
      );
      const bubble = FormatGui({
        content: md, footer: [{ label: '新动作', command: '/目录外操作' }],
        keyboard: [[{ label: '主线', command: '/查看主线', autoEnter: true }]]
      });
      const original = JSON.stringify(bubble.format.value);
      await useMessage()[0].send(bubble);
      await useMessage()[0].send(bubble.format.value);
      assert.equal(JSON.stringify(bubble.format.value), original);
    });
    assertDelivered(result);
    assert.equal(result.messages.length, 2);
    for (const message of result.messages) {
      const view = inspectMessage(message.nodes);
      assert.match(view.text, /加入炼丹师/);
      assert.deepEqual(view.commands, ['/商店 积分 r1_a', '/目录外操作', '/查看主线', '/我', '/商店']);
      assert.match(JSON.stringify(message.nodes), /"autoEnter":true/);
    }
    assert.equal(requests.filter(r => r.bid).length, 1);
  });
}

test('规则服务不可用时业务键盘、原生内容和重试按钮仍可发送，默认导航关闭', async t => {
  const { app, requests } = await gameFixture(t, () => ({ code: 'UNAVAILABLE' }), 503);
  const result = await app.invoke(app.events.groupMessage({ userId: 'new', platform: 'qq-bot' }), async () => {
    await assert.rejects(startFeatureVisibility);
    const [message] = useMessage();
    await message.send(FormatGui({ content: Format.createMarkdown().addText('重试'), bar: [{ label: '重试', command: '/我', autoEnter: true }] }));
    await message.send({ content: {
      text: '入口：/加入炼丹师',
      keyboard: { rows: [[{ id: 'go', label: '继续', action: { type: 'command', data: '/目录外继续' } }]] }
    } });
    assert.equal(requests.length, 1);
    await message.send(FormatGui({ content: Format.createMarkdown().addText('已创建'), keyboard: [[{ label: '引气', command: '/引气入体' }]] }));
  });
  assertDelivered(result);
  assert.deepEqual(inspectMessage(result.messages[0].nodes).commands, ['/我']);
  assert.match(JSON.stringify(result.actions), /目录外继续/);
  assert.match(JSON.stringify(result.actions), /加入炼丹师/);
  assert.deepEqual(inspectMessage(result.messages.at(-1)!.nodes).commands, ['/引气入体']);
});

test('帮助目录过滤未登记入口，同时保留玩家可见的教学入口', async t => {
  const content = catalog(0);
  const { app } = await gameFixture(t, request => request.path.includes('/business/')
    ? businessEnvelope(request.bid, { registered: false, moreVisibleCommands: [], foldVisibleCommands: [] })
    : { ...content, commandFeatures: { ...commands, 踏入仙途: 'account' } });
  await activate(app);
  const result = await app.runHandler(help, app.events.groupMessage({ userId: 'new', text: '/修仙帮助', platform: 'qq-bot' }));
  assertDelivered(result);
  assert.deepEqual(inspectMessage(result.messages[0].nodes).commands, ['/踏入仙途']);
});

test('活动大厅隐藏未开放菜单，保留服务端给出的救援和限时奇遇', async t => {
  const id = 'fb_' + 'a'.repeat(32);
  const { app } = await gameFixture(t, request => request.path.includes('/business/') ? businessEnvelope(request.bid, {
    limitedEvent: { activeCount: 0 }, guildCompetition: { phase: 'INACTIVE' },
    guildSecretRealmWar: { phase: 'INACTIVE', activeStartAt: '', activeEndAt: '', maxAttackPerWeek: 0, remainingAttackCount: 0 },
    access: { hasGuild: true }, newcomerVisible: false, giftCodesVisible: false, fishingBossEventId: id,
    guildDashboard: { Lines: ['求援：同门待援'], Buttons: [{ Label: '救援', Action: 'rescue', Target: 42 }] }
  }) : catalog(0));
  await activate(app);
  const result = await app.runHandler(activity, app.events.groupMessage({ userId: 'new', text: '/我的活动', platform: 'qq-bot' }));
  assertDelivered(result);
  const view = inspectMessage(result.messages[0].nodes);
  assert.ok(view.commands.includes('/宗门活动 救援 42'));
  assert.ok(view.commands.includes('/垂钓 奇遇 ' + id));
  assert.ok(!view.commands.includes('/宗门活动'));
});
