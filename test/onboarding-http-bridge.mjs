import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { createTestApp, inspectMessage } from 'alemonjs/testing';
import game from '../src/index.ts';
import { requestRobotBusiness, parseRobotBusinessEnvelope } from '../src/api/bot/robot-business.ts';
import { parseBackendRegistration } from '../src/api/bot/registration.ts';
import { parseOnboarding } from '../src/api/bot/onboarding.ts';
import { backendConnectionPools } from '../src/api/bot/connection-pools.ts';
import { showOnboarding } from '../src/response/onboarding/context.ts';
import { presentationCommandFilter, startFeatureVisibility } from '../src/utils/featureVisibility.ts';
import resGuide from '../src/response/resGuide.ts';

// The Go parent owns disposable SQLite/miniredis and checks the final ledgers.
// Real bot lifecycle, router, Context, Format and send receipts run here.
test('real bot HTTP bridge to isolated Go registration fixture', { skip: !process.env.ONBOARDING_BRIDGE_URL }, async () => {
  const url = new URL(process.env.ONBOARDING_BRIDGE_URL);
  assert.equal(url.protocol, 'http:');
  assert.equal(url.hostname, '127.0.0.1', 'bridge must never target a configured backend');
  const early = Number(process.env.ONBOARDING_BRIDGE_RETURN_MINUTES) === 150;
  const manualPill = process.env.ONBOARDING_BRIDGE_MANUAL_PILL === '1';
  mock.timers.enable({ apis: ['setTimeout'] });
  const app = createTestApp({ config: {
    processor: { repeated_user_time: 0 },
    'qq-bot': { app_id: '123456789' },
    'xiuxian-game': { backend: { api_url: url.href, robot_auth_token: 'secret', api_timeout_ms: 10000 } }
  } });
  let sequence = 0;
  let latest;
  let bubbles = 0;
  let middleware;
  const options = text => ({ text, userId: process.env.ONBOARDING_BRIDGE_BID, groupId: process.env.ONBOARDING_BRIDGE_REGION, botId: 'bridge-bot', platform: 'qq-bot', messageId: `bridge-${++sequence}` });
  const event = text => app.events.groupMessage(options(text));
  const remember = result => {
    assert.deepEqual(result.errors, []);
    for (const message of result.messages) {
      assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok, 'platform send must succeed');
      latest = message;
      bubbles++;
    }
    return result;
  };
  const text = () => inspectMessage(latest.nodes).text;
  const raw = () => JSON.stringify(latest.nodes);
  const request = async (text, operation, args = {}, decode = parseOnboarding) => {
    const e = event(text);
    const result = await app.invoke(e, () => requestRobotBusiness(e, operation, args, decode));
    remember(result);
    return result.value;
  };
  const read = async (command = '/继续引导') => {
    const result = await request(command, 'onboarding.view');
    assert.equal(result.success, true); assert.equal(result.branch, 'business');
    middleware = result.middleware;
    return result.data;
  };
  const show = async view => {
    const e = event('/继续引导');
    remember(await app.invoke(e, () => showOnboarding(e, view)));
  };
  const dispatch = async command => remember(await app.dispatch(event(command)));
  const deliverCallback = async button => {
    const command = button.options.data;
    const e = app.events.interaction(options(command), {
      InteractionId: `interaction-${sequence}`,
      InteractionData: JSON.stringify({ button_id: button.options.rawData.id, button_data: command })
    });
    remember(await app.dispatch(e));
  };
  const buttons = () => {
    const found = [];
    const walk = nodes => { for (const node of nodes) { if (node.type === 'Button' || node.type === 'MD.button') found.push(node); if (Array.isArray(node.value)) walk(node.value); } };
    walk(latest.nodes);
    return found;
  };
  const choose = async (view, command, rendered = true) => {
    const index = view.actions.findIndex(action => action.command === command);
    assert.ok(index >= 0, `unavailable choice ${command}`);
    const id = `ob${view.version.toString(36)}.${index}`;
    if (rendered) {
      const button = buttons().find(button => button.options?.data === command);
      assert.ok(button, raw());
      assert.equal(button.options.type, 'command');
      if (view.screen && view.status !== 'completed') assert.equal(button.options.autoEnter, true);
      await dispatch(command);
    } else {
      // Replay a legacy versioned callback. Current QQ keyboards send commands.
      await deliverCallback({ options: { data: command, rawData: { id } } });
      assert.match(text(), /本次未执行旧操作/);
    }
    assert.ok(!text().includes('连接暂时中断'), text());
    return read('/任务面板');
  };
  try {
    await app.mount(game);
    for (const [i, command] of ['/踏入仙途', '/我是 初行', '/我是 初行 女'].entries()) {
      const result = await request(command, 'account.register', { region: process.env.ONBOARDING_BRIDGE_REGION }, parseBackendRegistration);
      assert.equal(result.success, true, JSON.stringify([i,result.middleware.reason,result.middleware.replies.map(r=>r.title)])); assert.equal(result.branch, 'business');
      assert.equal(result.data.code, ['NEED_NAME', 'NEED_GENDER', 'OK'][i]);
    }
    const e = event('/引气入体');
    const prologue = (await app.invoke(e, () => requestRobotBusiness(e, 'guide.enter', {}, () => { throw new Error('prologue must use middleware'); }))).value;
    assert.equal(prologue.branch, 'middleware'); assert.equal(prologue.middleware.guide.action, 'entered');
    remember(await app.invoke(e, () => resGuide(e, prologue.middleware)));
    assert.ok(raw().includes('/签到'), raw());
    let view = await read();
    assert.equal(view.phase, 'checkin');
    const first = view;
    view = await choose(view, '/签到');
    assert.equal(view.phase, 'chapter');
    const cycle = view.checkinAtMs;
    assert.ok(cycle > 0);
    assert.equal(view.actions[0].label,'开始首次战斗');
    assert.match(text(), /突破目标：.+/);
    assert.match(text(), /完成首战 → 领取宝箱 → 修炼突破/);
    assert.deepEqual(buttons().map(b=>b.options.data), ['/主线挑战 1-1','/查看主线 1','/教学详情','/退出引导']);
    view = await choose(first, '/签到', false);
    assert.equal(view.phase, 'chapter'); assert.equal(view.version, first.version + 1);
    if (early) {
      if (!manualPill) await app.clock.advance(30 * 60_000 + 1);
      await dispatch(manualPill ? '/我 你好' : '/主页');
      assert.match(text(), /已接续上次进度/);
      assert.ok(raw().includes('/主线挑战 1-1'));
      view = await read('/任务面板');
      assert.equal(view.status, 'soft');
    }
    const beforeExitVersion = view.version;
    const exited = await request('/退出引导', 'onboarding.exit');
    assert.equal(exited.data.status, 'exited'); await show(exited.data);
    const stillExited = await request('/任务面板', 'onboarding.view');
    assert.equal(stillExited.data.status, 'exited');
    if (early) {
      view = await read(); assert.equal(view.status, 'active');
      await show(view);
    } else {
      await dispatch('/我的资料');
      assert.ok(raw().includes('/主线挑战 1-1'), text());
      view = await read('/任务面板');
      assert.equal(view.status, 'soft');
    }
    assert.equal(view.phase, 'chapter');
    assert.ok(view.version > beforeExitVersion);
    const trace = ['/签到'];
    for (let steps = 0; view.status !== 'completed' && steps < 64; steps++) {
      const push = manualPill && view.phase === 'farm' && !trace.includes('/主线挑战 1-2');
      const action = (push ? view.actions.find(a => a.command === '/主线挑战 1-2') : undefined) ?? view.actions.find(action => action.command === '/领取宝箱 1') ?? view.actions.find(action => action.command === '/闭关') ?? view.actions[0];
      assert.ok(action, `stuck at ${JSON.stringify(view)}`);
      if (action.command === '/领取宝箱 1') {
        assert.match(text(), /首个宝箱已解锁/);
        assert.equal(buttons()[0].options.data, action.command);
        assert.ok(raw().includes('/教学详情'));
      }
      trace.push(action.command); view = await choose(view, action.command);
      if (action.command === '/领取宝箱 1') {
        assert.equal(view.pendingChoice,'claim');
        assert.equal(view.checkinAtMs,cycle);
        if (view.phase === 'farm') {
          assert.equal(view.actions[0].label,'快速修炼 · 补满修为');
          assert.match(text(), /突破目标：.+ → .+/);
          assert.match(text(), /扫荡第一关 \d+ 次，消耗 \d+ 精力，预计获得 \d+ 修为/);
        }
      }
      if (action.command === '/突破') {
        assert.equal(view.checkinAtMs,cycle);
        assert.match(text(), /突破成功/);
        assert.deepEqual(buttons().map(b => b.options.data), ['/继续引导','/教学详情','/我'],raw());
        await dispatch('/继续引导');
      }
    }
    assert.equal(view.status, 'completed');
    assert.deepEqual(view.actions.map(action => action.command), ['/闭关']);
    assert.ok(text().includes('查看本轮积累'), text()); assert.ok(text().includes('尚未满15分钟'), text());
    assert.equal(trace.filter(command => command === '/签到').length, 1);
    assert.equal(trace.filter(command => command.startsWith('/主线挑战')).length, manualPill ? 2 : 1);
    assert.equal(trace.filter(command => command.startsWith('/主线扫荡')).length, 1);
    const returnResponse = await fetch(new URL('/__test/return', url), { method: 'POST' });
    assert.equal(returnResponse.status, 200); const preview = await returnResponse.json();
    assert.equal(preview.xp, early ? 62 : 200);
    const counts = async () => (await fetch(new URL('/__test/counts', url))).json();
    const before = await counts(); const returnTrace = []; let probes = 0; let sweeps = early ? 10 : 4;
    for (let [command, receipt, next] of [
      ['/出关', `累计修为：${preview.xp}`, early ? '/服用 精力丹 2' : '/主线扫荡 1-1 4'],
      ...(early ? [['/服用 精力丹 2', '50 → 110 (+60)', '/主线扫荡 1-1 10']] : []),
      [early ? '/主线扫荡 1-1 10' : '/主线扫荡 1-1 4', early ? '消耗精力：100' : '消耗精力：40', '/突破'],
      ['/突破', '当前境界：炼气三层', '/我的境界']
    ]) {
      if (command.startsWith('/主线扫荡')) {
        command = '/主线扫荡 1-1 ' + sweeps;
        receipt = '消耗精力：' + sweeps*10;
      }
      const rendered = buttons().find(b=>b.options.data===command);
      let button;
      if (command !== '/出关') {
        assert.ok(rendered,raw());
        assert.equal(rendered.options.type,'command');
        // Explicit probe for the old callback revision, not a bot followup read.
        const bound = await read('/任务面板');
        probes++;
        const index = bound.actions.findIndex(a=>a.command===command);
        assert.ok(index>=0);
        button = {options:{data:command, rawData:{id:'ob'+bound.version.toString(36)+'.'+index}}};
      }
      const beforeBubbles = bubbles;
      if (button && !(manualPill && command.startsWith('/服用'))) await deliverCallback(button);
      else await dispatch(command);
      assert.equal(bubbles, beforeBubbles + 1, 'receipt and next step share one bubble');
      if (command === '/出关') {
        const settled = Number(text().match(/累计修为：(\d+)/)?.[1]);
        assert.ok(settled >= preview.xp && settled <= Math.ceil(preview.xp*1.15),text());
        sweeps = Math.ceil((300-settled)/25);
        if (!early) next = '/主线扫荡 1-1 ' + sweeps;
      } else assert.ok(text().includes(receipt), text());
      if (command === '/出关') assert.ok(text().includes(`累计真气：${preview.qi}`), text());
      assert.deepEqual(buttons().map(button => button.options.data), command === '/突破' ? [next, '/任务面板'] : [next]);
      if (command.startsWith('/主线扫荡') || command.startsWith('/服用 精力丹')) {
        assert.ok(button, 'bound choice is required for deliberate replay');
        await deliverCallback(button);
        assert.ok(text().includes('本次未执行旧操作'), text());
        assert.deepEqual(buttons().map(button => button.options.data), [next]);
      }
      returnTrace.push(command);
    }
    const after = await counts();
    assert.equal((after['meditation.end'] ?? 0) - (before['meditation.end'] ?? 0), 1);
    assert.equal(after['onboarding.action'] - before['onboarding.action'], early ? (manualPill ? 4 : 5) : 3);
    assert.equal((after['items.consume'] ?? 0) - (before['items.consume'] ?? 0), manualPill ? 1 : 0);
    assert.equal(after['onboarding.view'], before['onboarding.view']+probes, 'followup must not read the course again');
    const businessTotal = values => Object.entries(values).filter(([key]) => !key.startsWith('HTTP ')).reduce((sum, [, count]) => sum + count, 0);
    assert.equal(businessTotal(after) - businessTotal(before)-probes, early ? 6 : 4, 'only deliberate gameplay requests and replay checks');
    // The startup catalogue and event-bound player access have different lifetimes.
    const policyPath = 'HTTP /api/v1/content/tianshu';
    assert.ok(before[policyPath] >= 1, 'real startup catalogue must load');
    const fresh = event('/新春');
    await app.invoke(fresh, startFeatureVisibility);
    const cached = await counts();
    const allowed = (await app.invoke(fresh, () => presentationCommandFilter(fresh))).value;
    assert.equal(allowed.known('/新春'), true);
    assert.equal(allowed('/新春'), allowed('/我的活动'));
    assert.equal(allowed('/无此活动测试指令'), false);
    await app.invoke(fresh, () => presentationCommandFilter(fresh));
    assert.equal((await counts())[policyPath], cached[policyPath] + 1, 'fresh event reads access exactly once');
    assert.deepEqual(trace, ['/签到','/主线挑战 1-1','/领取宝箱 1',...(manualPill ? ['/主线挑战 1-2','/主线扫荡 1-1 6'] : ['/主线扫荡 1-1 7']),'/突破','/闭关']);
    for (const bad of [{}, null, { ...view, status: 'exited' }, { ...view, actions: [{}, {}, {}] }]) {
      const parsed = parseRobotBusinessEnvelope({ success: true, branch: 'business', middleware, data: { committed: true }, onboarding: bad }, process.env.ONBOARDING_BRIDGE_BID, data => data);
      assert.equal(parsed.data.committed, true); assert.equal(parsed.onboardingPending, true); assert.equal(parsed.onboarding, undefined);
    }
    console.log(JSON.stringify({ result: 'PASS', realHTTP: true, nativeFramework: true, commands: trace, returnCommands: returnTrace, bubbles }));
  } finally {
    await app.dispose(); mock.timers.reset(); await shutdownLogger();
    backendConnectionPools.httpAgent.destroy(); backendConnectionPools.httpsAgent.destroy();
  }
});
