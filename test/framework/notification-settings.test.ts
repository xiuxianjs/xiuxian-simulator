import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { createTestApp, inspectMessage } from 'alemonjs/testing';
import handler from '../../src/response/notification/settings/res';
import { startFeatureVisibility } from '../../src/utils/featureVisibility';
import { businessEnvelope } from './fixture';
import axios from 'axios';

after(async () => { await shutdownLogger(); });

test('通知设置在启用功能过滤时仍提供每类独立的手动开关', async () => {
  // market（珍宝楼交易）默认关闭；其余分类默认开启，与服务端 notificationCategories 一致。
  const categories = [
    ['meditation', '闭关'], ['exploration', '秘境探索'], ['cave', '洞府灵田'], ['forge', '锻造委托'], ['spirit-pet', '灵宠寿命'], ['tribulation', '渡劫'],
    ['pk', '切磋与劫掠'], ['friend', '好友'], ['companion', '道侣'], ['master', '师徒'], ['team', '队伍'],
    ['guild', '宗门'], ['flymail', '飞信'], ['black-box', '黑盒'], ['market', '珍宝楼交易'], ['other', '其他及旧版通知']
  ].map(([id, label]) => ({ id, label, enabled: id !== 'market' }));
  const writes: unknown[] = [];
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw || '{}');
    res.setHeader('Content-Type', 'application/json');
    if (req.url?.endsWith('/player/categories')) {
      assert.equal(body.userId, 1);
      if (typeof body.enabled === 'boolean') {
        const category = categories.find(item => item.id === body.category);
        assert.ok(category);
        writes.push(body);
        category.enabled = body.enabled;
      }
      res.end(JSON.stringify({ data: categories }));
    } else if (req.url?.includes('/v1/content/tianshu')) {
      const data = req.url.includes('view=access')
        ? { gateVersion: 1, features: { notifications: true } }
        : {
            gateVersion: 1,
            intro: '',
            realmUnlocks: [],
            notes: [],
            commandFeatures: { 通知设置: 'notifications', 我的通知: 'notifications' },
            featureCatalog: [{ stageLevel: 0, stageName: '通用', features: [
              { id: 'notifications', name: '通知', description: '', realm: '无境界限制', realmReached: true, visible: true, conditions: [] }
            ] }]
          };

      res.end(JSON.stringify({ data }));
    } else {
      res.end(JSON.stringify({ data: businessEnvelope(String(req.headers['x-bid'] ?? ''), {}) }));
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const app = createTestApp({ config: {
    processor: { repeated_user_time: 0 },
    'qq-bot': { app_id: '123' },
    'xiuxian-game': { backend: { api_url: `http://127.0.0.1:${address.port}`, robot_auth_token: 'test', worker_token: 'test' } }
  } });
  try {
    const startup = await app.invoke(app.events.privateMessage({ platform: 'qq-bot' }), startFeatureVisibility);
    assert.deepEqual(startup.errors, []);
    for (const [text, page] of [
      ['/通知设置', 1], ['/通知设置 2', 2], ['/通知设置 3', 3], ['/通知设置 99', 4],
      ['/通知设置 team 关闭', 3], ['/通知设置 team 开启', 3]
    ] as const) {
      const result = await app.runHandler(handler, app.events.privateMessage({ text, platform: 'qq-bot' }));
      assert.deepEqual(result.errors, []);
      assert.equal(result.messages.length, 1);
      assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
      const view = inspectMessage(result.messages[0].nodes);
      assert.doesNotMatch(view.text, /黑盒/);
      const buttons = result.messages[0].nodes
        .flatMap(node => node.type === 'Markdown' ? node.value : [])
        .flatMap(node => node.type === 'MD.blockquote' && Array.isArray(node.value) ? node.value : [])
        .filter(node => node.type === 'MD.button');

      const visibleCategories = categories.filter(category => category.id !== 'black-box').slice((page - 1) * 4, page * 4);
      assert.equal(buttons.length, visibleCategories.length);
      for (const [index, item] of visibleCategories.entries()) {
        // team 是本轮唯一被指令切换的分类；market 保持默认关闭，其余维持默认开启。
        const enabled = item.id === 'team' ? !text.endsWith('关闭') : item.enabled;
        const action = enabled ? '关闭' : '开启';

        assert.match(view.text, new RegExp(`${item.label}[\\s\\S]*状态：${enabled ? '已开启' : '已关闭'}[\\s\\S]*‹${action}›`));
        assert.deepEqual(buttons[index], { type: 'MD.button', value: `‹${action}›`, options: { data: `/通知设置 ${item.id} ${action}`, autoEnter: false } });
      }
      assert.match(view.text, new RegExp(`第${page}/4页`));
      assert.match(view.text, /返回通知列表/);
    }
    assert.deepEqual(writes, [
      { userId: 1, category: 'team', enabled: false },
      { userId: 1, category: 'team', enabled: true }
    ]);
  } finally {
    await app.dispose();
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});

test('只在群内查询群订阅，分开显示订阅与投递状态', async t => {
  const blockedSubscription = {
    platform: 'qq-bot', channelId: 'other-group-placeholder', botId: null, targetScope: 'group',
    isEnabled: true, failureCount: 2, lastError: '内部诊断占位词', lastDeliveryAt: null,
    channelState: { state: 'blocked' }
  };
  let subscription: unknown = blockedSubscription;
  let failWrite = false;
  const app = createTestApp({ config: {
    processor: { repeated_user_time: 0 },
    'qq-bot': { app_id: '123' },
    'xiuxian-game': { backend: { api_url: 'http://offline.invalid', robot_auth_token: 'test', worker_token: 'test' } }
  } });
  t.after(() => app.dispose());
  const requests: unknown[] = [];
  const catalogue = { gateVersion: 1, intro: '', realmUnlocks: [], notes: [],
    commandFeatures: { 通知设置: 'notifications', 我的通知: 'notifications', 开启群订阅: 'notifications', 关闭群订阅: 'notifications' },
    featureCatalog: [{ stageLevel: 0, stageName: '通用', features: [
      { id: 'notifications', name: '通知', description: '', realm: '无境界限制', realmReached: true, visible: true, conditions: [] }
    ] }]
  };
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ data: catalogue }), { headers: { 'Content-Type': 'application/json' } }));
  t.mock.method(axios, 'create', () => ({
    async request(request: { url: string; data: string | { arguments: unknown } }) {
      if (request.url.includes('/content/tianshu')) {
        return { status: 200, headers: {}, data: JSON.stringify({ data: catalogue }) };
      }
      const body = typeof request.data === 'string' ? JSON.parse(request.data) : request.data;
      requests.push(body.arguments);
      return { status: 200, headers: {}, data: JSON.stringify({ data: businessEnvelope('test-user', { subscription }) }) };
    },
    async post(path: string, body: { enabled?: boolean }) {
      assert.ok(path.endsWith('/player/categories'));
      if (failWrite && typeof body.enabled === 'boolean') throw new Error('内部诊断占位词');
      return { data: { data: [{ id: 'flymail', label: '飞信', enabled: true }] } };
    }
  }));
  const group = await app.runHandler(handler, app.events.groupMessage({ text: '/通知设置', platform: 'qq-bot' }));
  const groupView = inspectMessage(group.messages[0].nodes);
  assert.deepEqual(requests.at(-1), { includeGroup: true });
  assert.match(groupView.text, /已订阅其他群[\s\S]*投递：平台主动通知受限[\s\S]*连续失败 2 次/);
  assert.doesNotMatch(groupView.text, /other-group-placeholder|内部诊断占位词/);
  assert.ok(groupView.commands.includes('/开启群订阅'));
  assert.ok(groupView.commands.includes('/关闭群订阅'));
  const privateResult = await app.runHandler(handler, app.events.privateMessage({ text: '/通知设置', platform: 'qq-bot' }));
  const privateView = inspectMessage(privateResult.messages[0].nodes);
  assert.deepEqual(requests.at(-1), { includeGroup: false });
  assert.match(privateView.text, /在接收通知的群内查看/);
  assert.doesNotMatch(privateView.text, /投递：|已订阅其他群/);
  assert.ok(!privateView.commands.some(command => command.endsWith('群订阅')));
  for (const [data, expected, enable, disable] of [
    [null, /尚未订阅/, true, false],
    [{ ...blockedSubscription, isEnabled: false }, /订阅已关闭/, true, false],
    [{ ...blockedSubscription, channelState: { state: 'allowed' } }, /最近一次检查可用/, true, true],
    [{ ...blockedSubscription, channelState: { state: 'unknown', retryAt: Date.now() + 60_000 } }, /等待重试/, true, true],
    [{ ...blockedSubscription, channelState: null }, /平台权限尚未确认/, true, true],
    [undefined, /群订阅暂时无法读取/, false, false]
  ] as const) {
    subscription = data;
    const result = await app.runHandler(handler, app.events.groupMessage({ text: '/通知设置', platform: 'qq-bot' }));
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, expected);
    assert.equal(view.commands.includes('/开启群订阅'), enable);
    assert.equal(view.commands.includes('/关闭群订阅'), disable);
  }
  failWrite = true;
  const failed = await app.runHandler(handler, app.events.privateMessage({ text: '/通知设置 flymail 关闭', platform: 'qq-bot' }));
  const failedView = inspectMessage(failed.messages[0].nodes);
  assert.match(failedView.text, /设置结果待核对/);
  assert.doesNotMatch(failedView.text, /内部诊断占位词|通知已关闭/);
  assert.ok(failedView.commands.includes('/通知设置'));
  assert.ok(!failedView.commands.includes('/通知设置 flymail 关闭'));
});
