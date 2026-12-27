import { profile, resource, access } from './busy-profile';
import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { getConfig, ResultCode, shutdownLogger } from 'alemonjs';
import { createMarkdownText } from '../../node_modules/@alemonjs/qq-bot/lib/format.js';
import { inspectMessage } from 'alemonjs/testing';
import { startFeatureVisibility } from '../../src/utils/featureVisibility';
import activity from '../../src/response/activity/res';
import router from '../../src/router';
import handler from '../../src/response/message/me/res';
import readAllHandler from '../../src/response/notification/read-all/res';
import { validateHomeNotifications } from '../../src/api/bot/home-notification-queries';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

// createTestApp owns the framework clock; freeze native delayed platform hooks separately.
before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => { mock.timers.reset(); await shutdownLogger(); });

for (const privateChat of [false, true]) {
  test(`资料页按服务端事实展示飞信和未送达通知，零计数时移除入口（${privateChat ? '私聊' : '群聊'}）`, async t => {
    let extra: { type: string; count: number }[] = [];
    let pending = true;
    const { app, requests } = await gameFixture(t, r => {
      if (r.path.endsWith('/online-encounter.check')) {
        const tomorrow = new Date(Date.now() + 86400000).toISOString();
        return businessEnvelope(r.bid, { triggered: false, pending: null, quotaExhausted: false, nextCheckAt: tomorrow, nextGameDayAt: tomorrow });
      }
      if (r.path.endsWith('/notifications.mark-all-read')) {
        pending = false;
        return businessEnvelope(r.bid, { count: 6 });
      }

      return businessEnvelope(r.bid, {
        profile: {
          ...profile,
          user: { ...profile.user, experience: 1199586 },
          realm: { id: 1, name: '炼气', level: 1, stageLevel: 1, experienceLimit: 2368000 },
          homeView: { ...profile.homeView, experienceText: '1.199586e+06/2.368e+06' }
        },
        notifications: pending ? [{ type: 'UNREAD_EMAIL', count: 1 }, { type: 'UNREAD_FLYMAIL', count: 3 }, { type: 'UNDELIVERED_NOTIFICATION', count: 2 }] : extra,
        atmosphere: { text: null, kind: 'none' }
      });
    });
    await app.mount({ responseRouter: router });
    const event = () => privateChat ? app.events.privateMessage({ text: '/我的信息', platform: 'qq-bot' }) : app.events.groupMessage({ text: '/我的资料', platform: 'qq-bot' });
    const result = await app.dispatch(event());
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(!view.commands.includes('/我的灵宠'));
    const profileMarkdown = result.messages[0].nodes.flatMap(node => node.type === 'Markdown' ? [createMarkdownText(node.value, privateChat ? 'c2c' : 'group')] : []).join('\n');
    const powerLine = profileMarkdown.split('\n').find(line => line.includes('战力：20'));
    assert.ok(powerLine);
    assert.match(powerLine, /战力：20 <qqbot-cmd-input/);
    const powerCommands = Array.from(powerLine.matchAll(/<qqbot-cmd-input text="([^"]+)"/g), ([, command]) => decodeURIComponent(command));
    assert.deepEqual(powerCommands, ['/战力对比 1', '/天赋']);
    assert.match(view.text, /修为：119\.96万 \/ 236\.8万/);
    assert.ok(view.commands.includes('/服用 聚灵丹 1'));
    assert.match(view.text, /未读飞信 3/);
    assert.match(view.text, /未送达通知 2/);
    assert.ok(view.commands.includes('/飞信'));
    assert.ok(view.commands.includes('/我的通知'));
    assert.ok(view.commands.includes('/我的邮件'));
    assert.deepEqual(requests.filter(r => !r.path.endsWith('/online-encounter.check')).map(r => r.path), ['/api/v2/robot/home-overview']);
    const nodes = result.messages[0].nodes.flatMap(node => node.type === 'Markdown' ? node.value : [])
      .flatMap(node => node.type === 'MD.blockquote' && Array.isArray(node.value) ? node.value : [node]);
    const command = view.commands.find(value => value === '/一键通知已读');
    assert.ok(command);
    assert.ok(nodes.some(node => node.type === 'MD.button' && node.options?.data === command && node.options.autoEnter === false));
    const input = { text: command, platform: 'qq-bot' };
    const receipt = await app.runHandler(readAllHandler, privateChat ? app.events.privateMessage(input) : app.events.groupMessage(input));
    assert.deepEqual(receipt.errors, []);
    assert.equal(receipt.actions[receipt.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    const readView = inspectMessage(receipt.messages[0].nodes);
    assert.match(readView.text, /状态：已读成功[\s\S]*本次已读：6 条[\s\S]*历史记录仍保留/);
    assert.ok(readView.commands.includes('/通知设置'));
    assert.ok(readView.commands.includes('/我的通知'));
    assert.ok(readView.commands.includes('/我的资料'));
    assert.equal(requests.at(-1)?.path, '/api/v2/robot/business/notifications.mark-all-read');
    const cleared = await app.runHandler(handler, event());
    assert.equal(cleared.actions[cleared.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    const empty = inspectMessage(cleared.messages[0].nodes);
    assert.doesNotMatch(empty.text, /未读飞信|未送达通知/);
    assert.ok(!empty.commands.includes('/我的通知'));
    assert.ok(!empty.commands.includes('/一键通知已读'));
    extra = [{ type: 'PENDING_FRIEND', count: 1 }, { type: 'MATURE_CAVE_PLOT', count: 2 }];
    const ripe = (await app.runHandler(handler, event())).messages[0];

    const ripeText = inspectMessage(ripe.nodes).text;
    assert.ok(ripeText.includes('‹日常›‹待办›‹天书›‹帮助›'));
    assert.ok(ripeText.includes('点「日常」收获'));
    assert.ok(ripe.commands.includes('/好友申请'));
    assert.equal(ripe.commands.filter(c => c === '/一键日常').length, 1);
    assert.ok(!ripe.commands.includes('/一键打理灵田'));
    assert.ok(!ripe.commands.includes('/一键通知已读'));
    extra = [{ type: 'UNREAD_ROBBERY', count: 2 }, { type: 'UNREAD_COUNTER_ATTACK', count: 1 }];
    const battle = (await app.runHandler(handler, event())).messages[0];

    assert.equal(battle.commands.filter(c => c === '/打劫记录').length, 1);
    assert.match(battle.text, /被打劫 2.*被反击 1/);
    assert.equal(battle.commands.filter(c => c === '/一键通知已读').length, 1);
  });
}

for (const privateChat of [false, true]) {
  test(`一键已读区分空名单、成功及待核对 private=${privateChat}`, async t => {
    let raw: unknown = { count: 0 };
    let interrupted = false;
    const { app, requests } = await gameFixture(t, request => {
      assert.ok(request.path.endsWith('/notifications.mark-all-read'));
      assert.deepEqual(request.body.arguments, {});
      if (interrupted) throw new Error('内部异常占位词');
      return businessEnvelope(request.bid, raw);
    });
    const input = { text: '/一键通知已读', platform: 'qq-bot' };
    const event = () => privateChat ? app.events.privateMessage(input) : app.events.groupMessage(input);
    for (const [data, expected] of [
      [{ count: 0 }, /暂无未读通知[\s\S]*本次已读：0 条/],
      [{ count: 111 }, /已读成功[\s\S]*本次已读：111 条/],
      [{ count: -1 }, /已读结果待核对[\s\S]*数量待确认/],
      [{ count: '7' }, /已读结果待核对[\s\S]*数量待确认/],
      [{ count: 1.5 }, /已读结果待核对[\s\S]*数量待确认/],
      [null, /已读结果待核对[\s\S]*数量待确认/]
    ] as const) {
      raw = data;
      const result = await app.runHandler(readAllHandler, event());
      assert.equal(result.messages.length, 1);
      const view = inspectMessage(result.messages[0].nodes);
      assert.match(view.text, expected);
      assert.match(view.text, /历史记录仍保留/);
      assert.deepEqual(view.commands, ['/通知设置', '/我的通知', '/我的资料', ...globalNavigationCommands]);
      assert.doesNotMatch(view.text, /内部异常占位词/);
    }
    interrupted = true;
    const failed = await app.runHandler(readAllHandler, event());
    const view = inspectMessage(failed.messages[0].nodes);
    assert.match(view.text, /已读结果待核对[\s\S]*数量待确认/);
    assert.deepEqual(view.commands, ['/通知设置', '/我的通知', '/我的资料', ...globalNavigationCommands]);
    assert.equal(requests.length, 7);
  });
}

test('主页通知契约允许新增类型，同时保持旧顺序、非零计数与去重校验', () => {
  const items = [{ type: 'UNREAD_EMAIL', count: 1 }, { type: 'UNREAD_FLYMAIL', count: 3 }, { type: 'UNDELIVERED_NOTIFICATION', count: 2 }];
  assert.deepEqual(validateHomeNotifications(items), items);
  assert.throws(() => validateHomeNotifications([...items].reverse()));
  assert.throws(() => validateHomeNotifications([{ type: 'UNREAD_FLYMAIL', count: 0 }]));
  assert.throws(() => validateHomeNotifications([items[1], items[1]]));
});

for (const { balance, recoverText, display } of [
  { balance: 549, recoverText: '(5minMax)', display: '549/550 (5minMax)' },
  { balance: 550, recoverText: '', display: '550/550' },
  { balance: 550, recoverText: '(0hMax)', display: '550/550' },
  { balance: 1680, recoverText: '（自然恢复暂停）', display: '1,680/550' }
]) {
  test(`我的资料统一资源行格式及同行服丹按钮：气血 ${balance} ${recoverText}`, async t => {
    const { app } = await gameFixture(t, r => businessEnvelope(r.bid, {
      profile: {
        ...profile,
        qi: { ...resource, current: 1680, cap: 550 },
        mental: { ...resource, current: 501, cap: 600 },
        homeView: { ...profile.homeView, qiRecoverText: '', mentalRecoverText: '(8hMax)' }
      },
      cultivationVitality: { balance, cap: 550, innAvailable: false, recoverText },
      notifications: [],
      atmosphere: { text: null, kind: 'none' }
    }));
    const result = await app.runHandler(handler, app.events.groupMessage({ text: '/我的资料', platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const output = result.messages[0];
    assert.equal(result.actions[output.actionIndex].results?.[0].code, ResultCode.Ok);
    const markdown = output.nodes.flatMap(node => node.type === 'Markdown' ? node.value : []);
    const labels: string[] = [];
    for (const [name, value] of [['元力', '1,680/550'], ['精力', '501/600 (8hMax)'], ['气血', display]]) {
      const line = markdown.findIndex(node => node.type === 'MD.text' && node.value === `${name}：${value}`);
      assert.notEqual(line, -1, name);
      const button = markdown.slice(line + 1).find(node => node.type === 'MD.button' || node.type === 'MD.newline');
      assert.ok(button?.type === 'MD.button', name);
      assert.equal(button.options?.data, `/服用 ${name}丹 1`);
      labels.push(button.value);
    }
    assert.equal(new Set(labels).size, 1);
    assert.ok(!inspectMessage(output.nodes).commands.includes('/怡红院'));
  });
}

test('仅开放队伍飞信时，未读入口直接进入队伍，避免落到未开放的好友页', async t => {
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, {
    profile: { ...profile, access: { ...access, canUseFifthLayerFeature: false } },
    notifications: [{ type: 'UNREAD_FLYMAIL', count: 1 }], atmosphere: { text: null, kind: 'none' }
  }));
  const result = await app.runHandler(handler, app.events.groupMessage({ text: '/我的资料', platform: 'qq-bot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(result.messages.length, 1);
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(result.messages[0].nodes);
  assert.match(view.text, /未读飞信 1/);
  assert.ok(view.commands.includes('/飞信 队伍'));
  assert.ok(!view.commands.includes('/飞信'));
  assert.ok(view.commands.includes('/一键通知已读'));
});

for (const { guildName, guildId, privateChat, canJoin } of [
  { guildName: '青云宗', guildId: 10, privateChat: false, canJoin: true },
  { guildName: '青云宗', guildId: 10, privateChat: true, canJoin: false },
  { guildName: '青云宗', guildId: undefined, privateChat: false, canJoin: false },
  { guildName: '青云宗', guildId: '占位输入', privateChat: false, canJoin: false },
  { guildName: null, guildId: undefined, privateChat: false, canJoin: false },
  { guildName: undefined, guildId: undefined, privateChat: false, canJoin: false }
]) {
  test(`资料宗门入口校验数字编号和会话：${String(guildName)} / ${String(guildId)} / 私聊=${privateChat}`, async t => {
    const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, {
      profile, guildName, guildId, notifications: [], atmosphere: { text: null, kind: 'none' }
    }));
    const input = { text: '/我的资料', platform: 'qq-bot' };
    const result = await app.runHandler(handler, privateChat ? app.events.privateMessage(input) : app.events.groupMessage(input));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(result.messages[0].nodes);
    if (guildName === undefined) {
      assert.doesNotMatch(view.text, /宗门：/);
    } else {
      assert.ok(view.text.includes(`宗门：${guildName ?? '无'}`));
    }
    const markdown = result.messages[0].nodes.flatMap(node => node.type === 'Markdown' ? node.value : []);
    const guildLine = markdown.findIndex(node => node.type === 'MD.text' && node.value.startsWith('宗门：'));
    const joinIndex = markdown.findIndex(node => node.type === 'MD.button' && node.options?.data?.startsWith('/加入宗门'));
    if (canJoin) {
      assert.ok(joinIndex > guildLine && guildLine >= 0);
      assert.ok(!markdown.slice(guildLine + 1, joinIndex).some(node => node.type === 'MD.newline'));
      const button = markdown[joinIndex];
      assert.ok(button.type === 'MD.button');
      assert.equal(button.options?.data, '/加入宗门 10');
      assert.equal(button.options?.autoEnter, false);
    } else {
      assert.equal(joinIndex, -1);
    }
    assert.equal(requests.filter(r => !r.path.endsWith('/online-encounter.check')).length, 1);
    assert.equal(requests[0].path, '/api/v2/robot/home-overview');
  });
}

for (const privateChat of [false, true]) {
  for (const active of [true, false, undefined]) {
    test(`资料不输出 QQ Markdown 不支持的 LaTeX 彩色字：私聊=${privateChat}，月卡=${String(active)}`, async t => {
      const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, {
        profile: { ...profile, homeView: { ...profile.homeView, hasMonthCard: active } },
        notifications: [], atmosphere: { text: null, kind: 'none' }
      }));
      const input = { text: '/我的资料', platform: 'qq-bot' };
      const result = await app.runHandler(handler, privateChat ? app.events.privateMessage(input) : app.events.groupMessage(input));
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1);
      assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
      const view = inspectMessage(result.messages[0].nodes);
      const nodes = JSON.stringify(result.messages[0].nodes);
      // QQ 官方 Markdown 只支持标题/样式/链接/图片/列表/引用/分割线，公式会原样显示为乱码。
      assert.doesNotMatch(nodes, /textcolor|\\\\color\{|\\\\text\{/, nodes);
      assert.match(view.text, /UID：1 /);
      assert.match(view.text, /道号：测试道友/);
      assert.ok(view.commands.includes('/个人中心'));
      assert.equal(requests.filter(r => !r.path.endsWith('/online-encounter.check')).length, 1);
    });
  }
}

test('道号按普通文本展示，保留原版顶部导航，底部提供个人中心、充值和设置', async t => {
  const name = 'A$\\{👩‍🚀';
  const { app, requests } = await gameFixture(t, r => {
    if (r.path.endsWith('/status-effects.list')) {
      return businessEnvelope(r.bid, { items: [] });
    }

    return businessEnvelope(r.bid, {
      profile: { ...profile, user: { ...profile.user, name }, homeView: { ...profile.homeView, hasMonthCard: true } },
      notifications: [], atmosphere: { text: null, kind: 'none' }
    });
  });
  await app.mount({ responseRouter: router });
  const dispatch = (text: string) => app.dispatch(app.events.groupMessage({ text, platform: 'qq-bot' }));
  const result = await dispatch('/我的资料');
  assert.equal(result.messages.length, 1);
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(result.messages[0].nodes);
  assert.doesNotMatch(JSON.stringify(result.messages[0].nodes), /\\\\color\{|\\\\text\{/);
  assert.ok(view.text.includes(name));
  assert.ok(view.commands.includes('/个人中心'));
  const markdown = result.messages[0].nodes.flatMap(node => node.type === 'Markdown' ? node.value : []);
  const buttons = markdown.flatMap(node => node.type === 'MD.button' ? [node.options?.data] : []);
  const header = ['/一键日常', '/任务面板 待办', '/天书', '/修仙帮助'];
  assert.deepEqual(buttons.slice(0, 4), header);
  assert.deepEqual(buttons.slice(-11, -8), ['/个人中心', '/充值', '/我的设置']);
  const status = markdown.find(node => node.type === 'MD.button' && node.options?.data === '/我的状态');
  assert.ok(status?.type === 'MD.button');
  assert.equal(status.options?.data, '/我的状态');

  assert.ok(view.commands.includes('/充值'));
  assert.ok(!view.commands.some(command => /^\/(改|我的称号)/.test(command)));
  const center = await dispatch('/个人中心');
  assert.deepEqual(center.errors, []);
  const card = inspectMessage(center.messages[0].nodes);
  for (const cmd of ['/我的设置', '/我的资料', '/我的称号']) assert.ok(card.commands.includes(cmd), cmd);
  const centerHeader = center.messages[0].nodes.flatMap(node => node.type === 'Markdown' ? node.value : [])
    .flatMap(node => node.type === 'MD.button' ? [node.options?.data] : []);
  assert.deepEqual(centerHeader.slice(0, 4), header);
  const footer: string[][][] = [[]];
  for (const node of center.messages[0].nodes.flatMap(item => item.type === 'Markdown' ? item.value : [])) {
    if (node.type === 'MD.newline') footer.push([]);
    if (node.type === 'MD.button') footer.at(-1)!.push([node.value, node.options?.data ?? '']);
  }
  assert.deepEqual(footer.filter(row => row.length).slice(-2), [
    [['‹返回›', '/我的资料'], ['‹资产›', '/全部资产'], ['‹设置›', '/我的设置'], ['‹安全›', '/安全中心']],
    [['‹成就›', '/我的成就'], ['‹故事›', '/我的故事'], ['‹权益›', '/我的权益'], ['‹登录›', '/登录']]
  ]);
  const rows = center.messages[0].nodes.flatMap(node => node.type === 'BT.group' ? node.value.map(row => row.value) : []);
  assert.deepEqual(rows.map(row => row.map(button => button.value)), [['加入频道'], ['我', '战', '本', '动', '店']]);
  const fields = center.messages[0].nodes.flatMap(node => node.type === 'Markdown' ? node.value : [])
    .flatMap(node => node.type === 'MD.blockquote' && Array.isArray(node.value) ? node.value : []);
  for (const [label, cmd] of [['道号', '/改名 '], ['性别', '/改性 女'], ['称号', '/我的称号'], ['签名', '/改签名 ']]) {
    const index = fields.findIndex(node => node.type === 'MD.text' && node.value.startsWith(label + '：'));
    assert.ok(index >= 0);
    const button = fields.slice(index + 1).find(node => node.type === 'MD.button' || node.type === 'MD.newline');
    assert.ok(button?.type === 'MD.button');
    assert.equal(button.options?.data, cmd);
    if (cmd !== '/我的称号') assert.equal(button.options?.autoEnter, false);
  }
  assert.match(card.text, /性别：男[^\n]*消耗改性卡/);
  assert.doesNotMatch(card.text, /改性别需消耗改性卡，请核对后发送/);
  assert.ok(card.commands.includes('/全部资产'));
  assert.doesNotMatch(card.text, /入道：|炼体：|仙途荣誉|仙缘关系|月卡：|上次签到/);
  assert.match(card.text, /\nUID：1\n/);
  assert.match(card.text, /暂未获取余额/);
  assert.doesNotMatch(card.text, /灵晶：0/);
  const statusResult = await dispatch(status.options.data);
  assert.deepEqual(statusResult.errors, []);
  assert.equal(statusResult.messages.length, 1);
  assert.match(inspectMessage(statusResult.messages[0].nodes).text, /我的状态/);
  assert.ok(requests.some(request => request.path.endsWith('/status-effects.list')));
});

test('改名确认气泡的真实按钮可提交原引用，取消返回我的资料', async t => {
  const confirmationRef = 'r1_3w5e11264sgsf_rn_1y2p0ij32e8e7_' + 'a'.repeat(24);
  const newName = '青云一二三四五六';
  const { app, requests } = await gameFixture(t, r => {
    if (r.path.endsWith('/profile.rename-preview')) {
      return businessEnvelope(r.bid, {
        currentName: '测试道友', newName, cardName: '更名卡', cardQuantity: 1,
        expiresAt: '2026-12-02T08:05:00Z', validForMinutes: 5, confirmationRef
      });
    }
    if (r.path.endsWith('/profile.rename-confirm')) {
      return businessEnvelope(r.bid, { action: 'rename', value: newName, cleared: false, outcome: 'renamed' });
    }
    if (r.path.endsWith('/profile.rename-cancel')) {
      return businessEnvelope(r.bid, { action: 'rename', value: '', cleared: false, outcome: 'cancelled' });
    }
    if (r.path.endsWith('/home-overview')) {
      return businessEnvelope(r.bid, { profile, notifications: [], atmosphere: { text: null, kind: 'none' } });
    }
    assert.ok(r.path.endsWith('/online-encounter.check'), r.path);
    return businessEnvelope(r.bid, { encounter: null });
  });
  await app.mount({ responseRouter: router });
  const dispatch = async (text: string) => {
    const result = await app.dispatch(app.events.groupMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    return inspectMessage(message.nodes);
  };

  const preview = await dispatch('/改名 ' + newName);
  assert.match(preview.text, /改名确认/);
  assert.match(preview.text, /当前道号：测试道友/);
  assert.ok(preview.text.includes('新道号：' + newName));
  assert.match(preview.text, /消耗：更名卡 ×1/);
  assert.match(preview.text, /有效期：5 分钟/);
  assert.doesNotMatch(preview.text, /改名成功/);
  const confirm = preview.commands.find(command => command.startsWith('/改名 确认 '));
  const cancel = preview.commands.find(command => command.startsWith('/改名 取消 '));
  assert.ok(confirm && cancel);
  for (const command of [confirm, cancel]) {
    assert.ok([...command].length <= 80);
    assert.ok(Buffer.byteLength(command, 'utf8') <= 100);
    assert.ok(command.endsWith(confirmationRef));
    assert.ok(!command.includes(newName));
  }
  assert.deepEqual(requests.map(r => r.path), ['/api/v2/robot/business/profile.rename-preview']);
  assert.match((await dispatch(confirm.slice(0, -1))).text, /确认编号无效/);
  assert.equal(requests.length, 1, 'truncated button must not request business');
  assert.match((await dispatch(cancel)).text, /道号：测试道友/);
  assert.equal(requests[2].path, '/api/v2/robot/home-overview');
  assert.equal(requests[2].body.messageText, '/我的资料');
  assert.deepEqual(requests[1].body.arguments, { confirmationRef });
  await dispatch('/改名 ' + newName);
  assert.match((await dispatch(confirm)).text, /改名成功/);
  assert.deepEqual(requests.at(-1)?.body.arguments, { confirmationRef });
});

test('非QQ平台的月卡用户保留普通道号', async t => {
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, {
    profile: { ...profile, homeView: { ...profile.homeView, hasMonthCard: true } },
    notifications: [], atmosphere: { text: null, kind: 'none' }
  }));
  const result = await app.runHandler(handler, app.events.groupMessage({ text: '/我的资料', platform: 'onebot' }));
  assert.deepEqual(result.errors, []);
  assert.equal(result.messages.length, 1);
  assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
  assert.doesNotMatch(JSON.stringify(result.messages[0].nodes), /textcolor|\\\\color\{/);
  assert.match(inspectMessage(result.messages[0].nodes).text, /道号：测试道友/);
});

for (const privateChat of [false, true]) {
  for (const signature of ['仙之巅傲世间，有我柠檬才有天！', '', '  ']) {
    test(`资料签名按内容展示（${privateChat ? '私聊' : '群聊'}，${JSON.stringify(signature)}）`, async t => {
      const { app } = await gameFixture(t, r => businessEnvelope(r.bid, {
        profile: { ...profile, user: { ...profile.user, signature } },
        notifications: [], atmosphere: { text: null, kind: 'none' }
      }));
      await app.mount({ responseRouter: router });
      const dispatch = (text: string) => {
        const input = { text, platform: 'qq-bot' };
        return app.dispatch(privateChat ? app.events.privateMessage(input) : app.events.groupMessage(input));
      };
      const home = await dispatch('/我的资料');
      if (signature.trim()) assert.ok(!inspectMessage(home.messages[0].nodes).text.includes(signature));
      const result = await dispatch('/个人中心');
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1);
      assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
      const fields = result.messages[0].nodes.flatMap(node => node.type === 'Markdown' ? node.value : [])
        .flatMap(node => node.type === 'MD.blockquote' && Array.isArray(node.value) ? node.value : []);
      assert.ok(fields.some(node => node.type === 'MD.text' && node.value.trim() === '签名：' + (signature.trim() || '未设置')));
      const editButton = fields.find(node => node.type === 'MD.button' && node.options?.data === '/改签名 ');
      assert.ok(editButton?.type === 'MD.button');
      assert.equal(editButton.options?.autoEnter, false);
    });
  }
}

test('主页优先展示 MID，未绑定时回退 UID，交互按钮使用数字 UID', async t => {
  let mid: string | undefined = 'QX000888';
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, {
    profile: { ...profile, user: { ...profile.user, mid } },
    notifications: [], atmosphere: { text: null, kind: 'none' }
  }));
  for (const expected of ['MID：QX000888', 'UID：1']) {
    const result = await app.runHandler(handler, app.events.groupMessage({ text: '/我的资料', platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(view.text.indexOf('道号：测试道友') < view.text.indexOf(expected));
    assert.ok(view.text.indexOf(expected) < view.text.indexOf('境界：炼气'));
    if (mid) assert.doesNotMatch(view.text, /UID：1/);
    assert.ok(view.commands.includes('/拜师 1'));
    assert.ok(view.commands.includes('/比试 1'));
    assert.ok(view.commands.includes('/战力对比 1'));
    assert.ok(!view.commands.includes('/战力对比'));
    mid = undefined;
  }
});

test('个人中心的社群行与更多一致，群聊置顶时不重复，全部资产不增加频道', async t => {
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, {
    profile, notifications: [], atmosphere: { text: null, kind: 'none' }
  }));
  const initial = app.run(() => getConfig().value);
  const group = 'https://example.com/group';
  await app.mount({ responseRouter: router });
  for (const pinned of [true, false]) {
    app.configure({
      ...initial,
      'xiuxian-game': { ...initial?.['xiuxian-game'], official_group_button_pinned: pinned, official_group_url: group }
    });
    for (const text of ['/个人中心', '/全部资产']) {
      const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
      assert.deepEqual(result.errors, []);
      const rows = result.messages[0].nodes.flatMap(node => node.type === 'BT.group' ? node.value.map(row => row.value) : []);
      const links = rows.flat().filter(button => button.options?.type === 'link');
      if (text === '/个人中心') {
        assert.deepEqual(rows.at(-2)?.map(button => button.value), ['加入群聊', '加入频道']);
        assert.deepEqual(links.map(button => button.options?.data), [group, 'https://pd.qq.com/s/b5peky32q']);
        assert.deepEqual(rows.at(-1)?.map(button => button.value), ['我', '战', '本', '动', '店']);
      } else {
        assert.deepEqual(links.map(button => button.options?.data), pinned ? [group] : []);
      }
    }
  }
});

test('个人中心按服务端余额展示货币、零值和大整数，首页不展示余额', async t => {
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, {
    profile: { ...profile, user: { ...profile.user, mid: 'QX202612221234567890', createdAt: '2026-02-01T17:00:00Z', lastCheckInTime: '2026-03-01T10:00:00Z' }, homeView: { ...profile.homeView, hasMonthCard: true } },
    guildName: '青云宗', bodyTrainingRealm: '淬体', notifications: [], atmosphere: { text: null, kind: 'none' },
    centerHighlights: { cultivationDays: 129, serverRank: 65, realmRank: 8, towerLayer: 37, achievements: 82,
      guildRole: '长老', companion: '月下', companionDays: 68 },
    centerBalances: { spiritStone: '9007199254740993', spiritsCrystal: '0', spiritsMilk: '325', fishingCoin: '80',
      signInCoin: '120', towerScore: '61', reputation: '12', tongxin: '8', greenBottle: 'invalid' }
  }));
  await app.mount({ responseRouter: router });
  const open = async (text: string) => {
    const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    return inspectMessage(result.messages[0].nodes).text;
  };
  const card = await open('/个人中心');
  assert.equal(requests.filter(r => r.path.endsWith('/home-overview')).length, 1);
  for (const expected of ['灵石：9,007,199,254,740,993', '灵晶：0', '道晶：325', '修行档案\n境界：炼气',
    '宗门：青云宗 · 长老', '道侣：月下 · 结缘第 68 天', '炼体：淬体', '本服战力：第 65 名', '同境战力：第 8 名',
    '镇妖塔：最高 37 层', '成就：已达成 82 项']) {
    assert.ok(card.includes(expected), expected);
  }
  assert.match(card, /境界：炼气\n战力：20\n灵根：暂无\n炼体：淬体\n入道：129 天\nMID：QX202612221234567890\n/);
  assert.doesNotMatch(card, /UID：|invalid|月卡：|上次签到|入道日期|小绿瓶|塔分|签到币|同心值|声望|灵鳞钱/);
  const assets = await open('/全部资产');
  for (const expected of ['灵石：9,007,199,254,740,993', '灵晶：0', '道晶：325', '灵鳞钱：80', '签到币：120', '塔分：61',
    '声望：12', '同心值：8', '小绿瓶：暂不可用']) assert.ok(assets.includes(expected), expected);
  assert.doesNotMatch(assets, /仙途荣誉|仙缘关系|invalid/);
  assert.doesNotMatch(await open('/我的资料'), /个人财富|仙途荣誉|仙缘关系|货币与资源|灵晶：|道晶：/);
});

test('个人中心沿用新手称号与私聊签名入口限制', async t => {
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, {
    profile: { ...profile, user: { ...profile.user, gender: 2 }, homeView: { ...profile.homeView, isEarlyStarter: true } },
    notifications: [], atmosphere: { text: null, kind: 'none' }
  }));
  await app.mount({ responseRouter: router });
  const input = { text: '/个人中心', platform: 'qq-bot' };
  for (const privateChat of [false, true]) {
    const result = await app.dispatch(privateChat ? app.events.privateMessage(input) : app.events.groupMessage(input));
    assert.deepEqual(result.errors, []);
    const fields = result.messages[0].nodes.flatMap(node => node.type === 'Markdown' ? node.value : [])
      .flatMap(node => node.type === 'MD.blockquote' && Array.isArray(node.value) ? node.value : []);
    const has = (command: string) => fields.some(node => node.type === 'MD.button' && node.options?.data === command);
    assert.equal(has('/我的称号'), false);
    assert.equal(has('/改签名 '), privateChat);
    assert.ok(has('/改性 男'));
  }
});

for (const mode of ['combined', 'legacy', 'malformed'] as const) {
  test(`资料气泡复用当前事件的权限并兼容旧回包 (${mode})`, async t => {
    const features = { profile: true, bag: true, locked: false };
    const { app, requests } = await gameFixture(t, request => {
      if (request.path.endsWith('?view=access')) return { gateVersion: 1, features };
      if (request.path.endsWith('/content/tianshu')) return {
        gateVersion: 1, intro: '', realmUnlocks: [], notes: [],
        commandFeatures: { 储物袋: 'bag', 我的邮件: 'locked', 我的资料: 'profile' },
        featureCatalog: [{ stageLevel: 0, stageName: '', features: Object.keys(features).map(id => ({
          id, name: id, realm: '', description: '', realmReached: true, visible: true, conditions: []
        })) }]
      };
      if (request.path.endsWith('/online-encounter.check')) {
        const tomorrow = new Date(Date.now() + 86400000).toISOString();
        return businessEnvelope(request.bid, { triggered: false, pending: null, quotaExhausted: false, nextCheckAt: tomorrow, nextGameDayAt: tomorrow });
      }
      return businessEnvelope(request.bid, {
        profile,
        notifications: [{ type: 'UNREAD_EMAIL', count: 1 }],
        atmosphere: { text: null, kind: 'none' },
        ...(mode === 'legacy' ? {} : { presentationAccess: { gateVersion: 1, features: mode === 'combined' ? features : { bag: 'true' } } })
      });
    });
    await app.invoke(app.events.groupMessage(), startFeatureVisibility);
    for (let i = 0; i < 2; i++) {
      const result = await app.runHandler(handler, app.events.groupMessage({
        text: '/我的资料', platform: 'qq-bot', userId: 'profile-' + i, messageId: 'profile-' + i
      }));
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1);
      assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
      const view = inspectMessage(result.messages[0].nodes);
      assert.ok(view.commands.includes('/储物袋'));
      assert.ok(view.commands.includes('/个人中心'));
      assert.ok(!view.commands.includes('/我的邮件'));
    }
    assert.equal(requests.filter(r => r.path.endsWith('/home-overview')).length, 2);
    assert.equal(requests.filter(r => r.path.endsWith('?view=access')).length, mode === 'combined' ? 0 : 2);
  });
}

test('个人活动保留新人狂欢和回归活动，资料页不展示这两个入口', async t => {
  const { app, requests } = await gameFixture(t, r => {
    const features = { comeback: true, newcomer: true };
    if (r.path.endsWith('?view=access')) return { gateVersion: 1, features };
    if (r.path.endsWith('/content/tianshu')) return {
      gateVersion: 1, intro: '', realmUnlocks: [], notes: [],
      commandFeatures: { 回归奖励: 'comeback', 新人狂欢: 'newcomer' },
      featureCatalog: [{ stageLevel: 0, stageName: '', features: Object.keys(features).map(id => ({
        id, name: id, realm: '', description: '', realmReached: true, visible: true, conditions: []
      })) }]
    };
    if (r.path.endsWith('/native-comeback.overview')) {
      return businessEnvelope(r.bid, { enabled: false, current: null, rules: { smallSilentDays: 7, largeSilentDays: 30, expireDays: 7 } });
    }
    if (r.path.endsWith('/activity.hub')) {
      return businessEnvelope(r.bid, {
        limitedEvent: { activeCount: 0 }, guildCompetition: { phase: 'INACTIVE' },
        guildSecretRealmWar: { phase: 'INACTIVE', activeStartAt: '', activeEndAt: '', maxAttackPerWeek: 0, remainingAttackCount: 0 },
        access: { hasGuild: false, canAccessOverseasIsland: false }, newcomerVisible: true, giftCodesVisible: false
      });
    }
    const { isNewcomer: _, ...profileFacts } = profile;
    return businessEnvelope(r.bid, {
      profile: { ...profileFacts, ...(r.bid === 'newcomer' ? { isNewcomer: true } : {}) },
      notifications: [], atmosphere: { text: null, kind: 'none' }
    });
  });
  await app.invoke(app.events.groupMessage(), startFeatureVisibility);
  for (const [route, text, userId, showsNewcomer] of [
    [activity, '/我的活动', 'veteran', true],
    [handler, '/我的资料', 'newcomer', false],
    [handler, '/我的资料', 'veteran', false]
  ] as const) {
    const result = await app.runHandler(route, app.events.privateMessage({ text, userId, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(message.nodes);
    assert.equal(view.commands.includes('/回归活动'), text === '/我的活动', text);
    assert.equal(view.commands.includes('/新人狂欢'), showsNewcomer, text);
    if (text === '/我的活动') {
      assert.match(view.text, /‹新人狂欢›——初入仙途，寻仙问道\n+> ‹回归活动›——查看回归资格与签到奖励/u);
    }
  }

  await app.mount({ responseRouter: router });
  for (const text of ['/回归活动', '/回归奖励', '/回归签到']) {
    const result = await app.dispatch(app.events.privateMessage({ text, userId: 'veteran', platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    assert.match(inspectMessage(message.nodes).text, /本服回归活动暂未开启/);
    assert.equal(requests.filter(r => r.path.endsWith('/native-comeback.overview')).at(-1)?.body.messageText, text);
  }
});

test('资料页直接使用服务端对应血脉的立绘，图片下方显示四项资料', async t => {
  let selected = true;
  let bloodline = 2;
  let details: { name: string; realm: string; power: number; enhancement?: number } | undefined = {
    name: '墨羽', realm: '筑基四层', power: 12345, enhancement: 3
  };
  const { app } = await gameFixture(t, r => r.path.endsWith('/spirit-pet-portraits')
    ? [
      { species: 'wandudiao', bloodline: 2, imageUrl: 'https://images.example.test/wandudiao-ling.png' },
      { species: 'wandudiao', bloodline: 4, imageUrl: 'https://images.example.test/wandudiao-qi.png' }
    ]
    : businessEnvelope(r.bid, {
    profile, notifications: [], atmosphere: { text: null, kind: 'none' },
    cultivationVitality: { balance: 1680, cap: 1680, recoverText: '(0hMax)' },
    ...(selected ? { spiritPetPortrait: { species: 'wandudiao', bloodline, details } } : {})
  }));
  const run = async (privateChat = false) => {
    const event = privateChat ? app.events.privateMessage : app.events.groupMessage;
    const result = await app.runHandler(handler, event({ text: '/我的资料', platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const card = result.messages[0];

    return {
      commands: card.commands,
      markup: card.nodes.flatMap(node => node.type === 'Markdown'
        ? [createMarkdownText(node.value, privateChat ? 'c2c' : 'group')] : []).join('\n')
    };
  };

  const lingPortrait = /!\[text #128px #128px\]\(https:\/\/images\.example\.test\/wandudiao-ling\.png\)/;
  for (const privateChat of [false, true]) {
    const card = await run(privateChat);
    assert.match(card.markup, lingPortrait);
    assert.match(card.markup, /战力：20 (?!✊)[\s\S]*气血：[\s\S]*wandudiao-ling\.png\)[\s\S]*名称：墨羽[\s\S]*境界：筑基四层[\s\S]*血脉：灵 \+3[\s\S]*战力：12,345/);
    assert.doesNotMatch(card.markup, /出战灵宠|qqbot-media:\/\//);
    assert.ok(!card.commands.includes('/我的灵宠'));
  }

  details = { name: '墨羽', realm: '筑基四层', power: 12345, enhancement: 0 };
  assert.match((await run()).markup, /血脉：灵 \+0/);
  bloodline = 4;
  assert.match((await run()).markup, /wandudiao-qi\.png\)[\s\S]*血脉：奇 \+0/);
  bloodline = 2;
  details = undefined;
  const oldServer = (await run()).markup;
  assert.match(oldServer, lingPortrait);
  assert.doesNotMatch(oldServer, /出战灵宠|名称：|血脉：|战力：12,345/);
  details = { name: '异常\n内容', realm: '筑基四层', power: 12345 };
  assert.doesNotMatch((await run()).markup, /异常|血脉：/);
  selected = false;
  assert.doesNotMatch((await run()).markup, /images\.example\.test|未指定出战|血脉：/);
});
