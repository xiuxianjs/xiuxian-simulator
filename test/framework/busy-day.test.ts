import { profile } from './busy-profile';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

const routine = '/一键日常';
const due = '/任务面板 待办';
const combined = '/一键领取活跃奖励';
const guild = '/一键领取宗门活跃奖励';
const empty = { state: 'empty' };
const settled = {
  state: 'settled',
  receipt: { partial: false, claimed: [{ userName: '道友', requiredPoints: 10, issued: [{ name: '灵石', amount: 11, type: 'currency' }] }] }
};
const wire = (key: string) => {
  if (!process.env.BUSY_WIRE) return;
  const line = readFileSync(process.env.BUSY_WIRE, 'utf8')
    .split('\n')
    .find(row => row.includes(key + '='));
  assert.ok(line);
  return JSON.parse(line.split(key + '=')[1]).data.data;
};

test('忙碌玩家一次领取两个周期，部分缺失时不掩盖已到账奖励', async t => {
  let data: unknown;
  const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const send = async () => {
    const result = await app.dispatch(app.events.privateMessage({ text: combined, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(view.commands.includes(due));
    assert.ok(!view.commands.some(command => command.includes('领取')));
    return view.text;
  };
  data = wire('BUSY_RECEIPT') ?? { daily: settled, weekly: settled };
  assert.equal((await send()).split('灵石×11').length, 3);
  data = { daily: settled, weekly: { state: 'settled', receipt: {} } };
  assert.match(await send(), /灵石×11[\s\S]+待核对/);
  data = { daily: empty, weekly: empty };
  assert.equal((await send()).split('没有可领取').length, 3);
  assert.equal(requests.length, 3);
  assert.ok(requests.every(r => r.path.endsWith('/activity-points.claim-all') && r.idempotencyKey));
});

test('任务面板服务端全量回执可读，旧别名保留，查询失败不冒充清空', async t => {
  let data = wire('BUSY_PANEL') ?? {};
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, data));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const text of [due, '/我的任务 待办', '/修仙面板 待办']) {
    const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    const view = inspectMessage(result.messages[0].nodes);
    if (process.env.BUSY_WIRE) {
      assert.match(view.text, /今日待办/);
      data = wire('BUSY_PANEL_BUBBLE');
      const replay = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
      assert.deepEqual(replay.errors, []);
      const compact = inspectMessage(replay.messages[0].nodes);
      assert.equal(compact.text, view.text);
      assert.deepEqual(compact.commands, view.commands);
      data = wire('BUSY_PANEL');
      assert.equal(view.commands.filter(c => c === routine).length, 1);
    }
    assert.ok(view.commands.includes(due));
    assert.doesNotMatch(view.text, /没有可操作/);
  }
  data = {};
  const failed = await app.dispatch(app.events.privateMessage({ text: due + ' 2', platform: 'qq-bot' }));
  assert.ok(inspectMessage(failed.messages[0].nodes).commands.includes(due + ' 2'));
});

test('忙碌玩家上线只点可见按钮，办完免费事项，保留自选与未确认状态后下线', async t => {
  const tend = '/一键打理灵田';
  const done = new Set<string>();
  const item = (label: string, command: string, statusText = '可办理') => ({
    label,
    command,
    statusText,
    visible: true,
    priority: done.has(command) ? 30 : 10,
    status: done.has(command) ? 'COMPLETED' : 'ACTIONABLE',
    actionLabel: command.slice(1)
  });
  function overview() {
    const groups = {
      checkin: [item('日常签到', '/签到')],
      activity: [
        item('日常活跃', combined),
        item('周常活跃', combined),
        ...['日常活跃', '周常活跃'].map(label => ({ ...item(label, '/' + label, '2/5'), status: 'IN_PROGRESS', priority: 20 }))
      ],
      cultivation: [item('灵田', tend), item('闭关', '/闭关'), item('突破', '/突破')],
      dungeon: [item('主线', '/查看主线'), item('秘境', '/秘境列表')],
      guild: [
        item('宗门活跃', guild),
        item('宗门签到', '/签到'),
        { ...item('宗门采矿', '', '1/3小时 · 进行中，剩余0小时30分钟'), status: 'IN_PROGRESS', priority: 20 }
      ],
      master: [item('师徒', '/师徒任务')],
      companion: [item('道侣', '/道侣任务')],
      event: [{ ...item('活动', '/活动'), priority: 50, status: 'ERROR' }],
      auto: [item('自动', '/自动任务')]
    };
    return {
      errands: true,
      requestedTab: '',
      view: {
        defaultTabKey: 'activity',
        tabs: Object.entries(groups).map(([tabKey, items]) => ({
          tabKey,
          tabName: tabKey,
          visible: tabKey !== 'auto',
          hasActionable: items.some(i => i.status === 'ACTIONABLE'),
          items
        }))
      }
    };
  }
  const { app, requests } = await gameFixture(t, request => {
    const respond = (data: unknown) => businessEnvelope(request.bid, data);
    if (request.path.endsWith('/online-encounter.check'))
      return respond({ triggered: false, pending: null, nextCheckAt: '2099-01-01T00:00:00Z', nextGameDayAt: '2099-01-01T16:00:00Z', quotaExhausted: false });
    if (request.path.endsWith('/home-overview')) return respond({ profile, notifications: [], atmosphere: { text: null, kind: 'none' } });
    if (request.path.endsWith('/task-panel.view')) {
      if ((request.body.arguments as { tab: string }).tab === '待办') {
        assert.equal(request.errandsBubble, 'v1');
        assert.deepEqual(request.body.arguments, { tab: '待办' });
      }
      return respond(overview());
    }
    assert.ok(request.path.endsWith('/checkin.routine'));
    assert.equal(request.dailyBubble, 'v1');
    assert.ok(request.idempotencyKey);
    assert.deepEqual(request.body.arguments, {});
    for (const cmd of ['/签到', tend, combined, guild]) done.add(cmd);
    const result = (data: unknown) => ({ state: 'settled', receipt: data });
    const reward = result({ claimed: [{ id: 1, description: '低档', threshold: 10 }], message: '领取成功', partial: false });
    return respond({
      checkin: result({
        results: [
          { name: '日常签到', status: 'done', message: '签到成功' },
          { name: '宗门签到', status: 'done', message: '签到成功' }
        ]
      }),
      plots: result({ message: '浇灌：2 项\n除草：1 项\n结果：收割 1 块灵田\n收获：聚灵草 ×3' }),
      mining: result({ outcome: 'settled', message: '采矿结算 1 小时，个人贡献点 +20，宗门日活 +5' }),
      activity: result(wire('BUSY_RECEIPT') ?? { daily: settled, weekly: settled }),
      guild: result(wire('BUSY_GUILD') ?? { daily: reward, weekly: reward }),
      newcomer: result({ claimedCount: 2, spiritCrystal: 5, vipExpYuan: 0 }),
      remaining: result(overview())
    });
  });
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const steps: { command: string; text: string; commands: string[] }[] = [];
  async function tap(command: string) {
    const last = steps.at(-1);
    if (last) assert.ok(last.commands.includes(command), JSON.stringify(last));
    const result = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1, command);
    const { text, commands } = inspectMessage(result.messages[0].nodes);
    steps.push({ command, text, commands: [...commands] });
    return steps.at(-1)!;
  }
  const home = await tap('/我');
  assert.equal(home.commands.filter(c => c === routine).length, 1);
  assert.ok(!home.commands.includes('/签到'));
  const n = requests.length;
  const end = await tap(routine);
  assert.equal(requests.length, n + 1);
  assert.match(end.text, /签到成功[\s\S]+聚灵草[\s\S]+采矿结算[\s\S]+灵石[\s\S]+宗门日常 \d+点：[\s\S]+宗门周常 \d+点：[\s\S]+灵晶×5[\s\S]+剩余待办/);
  assert.match(end.text, /剩余待办 · 自选 6 项 · 进行中 1 项/);
  assert.match(end.text, /未查到：活动/);
  assert.doesNotMatch(end.text, /快捷办理 0 项|剩余0小时30分钟|日常活跃 · 2\/5/);
  assert.ok(!end.commands.some(c => ['/日常活跃', '/周常活跃', due + ' 2', '/宗门采矿'].includes(c)));
  assert.ok(!end.commands.some(c => done.has(c) || c === routine || c === '/自动任务'));
  assert.equal(requests.filter(r => r.path.endsWith('/task-panel.view')).length, 0);
  const details = await tap(due);
  assert.match(details.text, /日常活跃 · 2\/5 · 周常活跃 · 2\/5/);
  assert.match(details.text, /剩余0小时30分钟/);
  if (process.env.BUSY_PREVIEW) writeFileSync(process.env.BUSY_PREVIEW, JSON.stringify(steps));
});

test('宗门日周合领仅一边返回时保留已领取明细，另一边提示核对', async t => {
  const receipt = wire('BUSY_GUILD')?.daily ?? {
    state: 'settled',
    receipt: { claimed: [{ id: 1, threshold: 10, description: '低档' }], message: '领取成功', partial: false }
  };
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, { daily: receipt, weekly: { state: 'unknown' } }));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const result = await app.dispatch(app.events.privateMessage({ text: guild, platform: 'qq-bot' }));
  const view = inspectMessage(result.messages[0].nodes);
  assert.match(view.text, /宗门日常[\s\S]*已领取[\s\S]*宗门周常[\s\S]*待核对/);
  assert.ok(view.commands.includes('/宗门周常') && view.commands.includes(due));
  assert.ok(!view.commands.some(command => command.includes('领取')));
});

test('一键日常真实合并回执与部分故障，查询失败不丢到账，不能重发整批', async t => {
  let answer: unknown;
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, answer));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const send = async () => {
    const result = await app.dispatch(app.events.groupMessage({ text: routine, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(!view.commands.some(c => [routine, combined, guild, '/签到', '/一键打理灵田', '/新人任务领取 全部'].includes(c)));
    return view;
  };
  if (process.env.BUSY_WIRE) {
    answer = wire('ROUTINE_FULL');
    const full = await send();
    answer = wire('ROUTINE_BUBBLE');
    const bubble = await send();
    assert.equal(bubble.text, full.text);
    assert.deepEqual(bubble.commands, full.commands);
    assert.match(full.text, /收割 2 块灵田/);
    assert.match(full.text, /个人贡献点 \+20[\s\S]+个人灵石 \+2000/);
    assert.ok(!full.commands.includes('/宗门采矿'));
    assert.ok(full.commands.includes(due));
    assert.ok(!full.commands.includes('/宗门周常'));
    assert.equal(full.text.split('灵石×11').length, 3);
    assert.match(full.text, /宗门日常 20点：贡献点 ×2[\s\S]+宗门周常 40点：贡献点 ×3[\s\S]+剩余待办/);
    assert.match(full.text, /已累积30分钟/);
    assert.doesNotMatch(full.text, /一键领取宗门|已领取 1 档|#1|采矿完成！|本月累计1天/);
    if (process.env.BUSY_PREVIEW) writeFileSync(process.env.BUSY_PREVIEW + '.full', JSON.stringify({ text: full.text, commands: full.commands }));
  }
  const blocked = {
    label: '宗门采矿', command: routine, status: 'ACTIONABLE', statusText: '可领取10灵石', priority: 10, visible: true
  };
  const tabs = ['checkin', 'activity', 'cultivation', 'dungeon', 'guild', 'master', 'companion', 'event', 'auto'].map(tabKey => ({
    tabKey, tabName: tabKey, visible: tabKey === 'guild', hasActionable: tabKey === 'guild', items: tabKey === 'guild' ? [blocked] : []
  }));

  answer = {
    mining: { state: 'settled', receipt: { outcome: 'capacity', message: '保留1小时采矿进度，入池需10灵石容量，剩余5，还差5。' } },
    remaining: { state: 'settled', receipt: { errands: true, requestedTab: '', view: { defaultTabKey: 'guild', tabs } } }
  };
  const capacity = await send();
  assert.match(capacity.text, /状态：结果待核对/);
  assert.match(capacity.text, /暂未结算[\s\S]+还差5/);
  assert.ok(capacity.commands.includes(due));
  assert.doesNotMatch(capacity.text, /可领取10灵石|仍待核对/);
  answer = {
    activity: { state: 'settled', receipt: { daily: settled, weekly: { state: 'unknown' } } },
    plots: { state: 'unknown' },
    guild: { state: 'unavailable' }
  };
  const partial = await send();
  assert.match(partial.text, /状态：部分完成/);
  assert.match(partial.text, /灵田结果待核对[\s\S]+剩余待办暂未查到[\s\S]+灵石×11/);
  assert.ok(partial.commands.includes(due));
});

test('待办首屏只有一个一键日常，回执只列数量，翻页不再次办理', async t => {
  const included = ['/签到', '/一键打理灵田', combined, guild, '/新人任务领取 全部'];
  const choices = ['/查看主线', '/闭关', '/秘境列表', '/突破', '/通天塔', '/妖塔', '/师徒任务', '/道侣任务', '/宗门商店'];
  const items = [...included, ...choices].map(command => ({
    label: command.slice(1),
    status: 'ACTIONABLE',
    statusText: '可办理',
    command,
    visible: true,
    priority: 10
  }));
  const tabs = ['checkin', 'activity', 'cultivation', 'dungeon', 'guild', 'master', 'companion', 'event', 'auto'].map(tabKey => ({
    tabKey,
    tabName: tabKey,
    visible: tabKey !== 'auto',
    hasActionable: tabKey === 'activity',
    items: tabKey === 'activity' ? items : []
  }));
  const remaining = { errands: true, requestedTab: '', view: { defaultTabKey: 'activity', tabs } };
  const { app, requests } = await gameFixture(t, r =>
    businessEnvelope(r.bid, r.path.endsWith('/checkin.routine') ? { remaining: { state: 'settled', receipt: remaining } } : remaining)
  );
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const tap = async (text: string) => {
    const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(!view.commands.some(c => included.includes(c)));
    const bar = result.messages[0].nodes.find(node => node.type === 'BT.group');
    assert.ok(bar?.type === 'BT.group');
    assert.deepEqual(bar.value[0].value.map(button => button.value), ['我', '战', '本', '动', '店']);
    const commands = inspectMessage(result.messages[0].nodes.filter(node => node.type === 'Markdown')).commands;
    assert.ok(commands.length <= 9, commands.join(','));
    return { ...view, commands };
  };
  const home = await tap(due);
  assert.equal(home.commands.filter(c => c === routine).length, 1);
  const result = await tap(routine);
  assert.ok(!result.commands.includes(routine));
  assert.match(result.text, /仍待核对[\s\S]+自选 9 项/);
  assert.doesNotMatch(result.text, /后续页|宗门商店/);
  assert.ok(result.commands.includes(due));
  const first = await tap(due);
  assert.ok(first.commands.includes(due + ' 2'));
  const next = await tap(due + ' 2');
  const shown = [...first.commands, ...next.commands].filter(c => choices.includes(c));
  assert.deepEqual(shown, choices);
  assert.equal(requests.filter(r => r.path.endsWith('/checkin.routine')).length, 1);
  items.splice(-2);
  const seven = await tap(routine);
  assert.ok(!seven.commands.includes(due + ' 2'));
  assert.ok(seven.commands.includes(due));
  assert.match(seven.text, /自选 7 项/);
});

test('一键日常区分已签、未开放和部分领取，保留非零待办', async t => {
  const items = Array.from({ length: 21 }, (_, i) => ({
    label: '任务' + i, status: i < 17 ? 'ACTIONABLE' : 'IN_PROGRESS', statusText: '进行中',
    command: '/任务' + i, visible: true, priority: i < 17 ? 10 : 20
  }));
  const tabs = ['checkin', 'activity', 'cultivation', 'dungeon', 'guild', 'master', 'companion', 'event', 'auto'].map(tabKey => ({
    tabKey, tabName: tabKey, visible: tabKey === 'activity', hasActionable: tabKey === 'activity', items: tabKey === 'activity' ? items : []
  }));
  const result = (receipt: unknown) => ({ state: 'settled', receipt });
  const data: Record<string, { state: string; receipt?: unknown }> = {
    checkin: result({ results: [{ name: '日常签到', status: 'skip', message: '今日已签到' }] }),
    plots: result({ message: '浇灌：32 项\n收割：暂无成熟灵植' }),
    activity: result({ daily: empty, weekly: empty }),
    guild: result({ daily: empty, weekly: empty }),
    mining: empty, newcomer: empty,
    remaining: result({ errands: true, requestedTab: '', view: { defaultTabKey: 'activity', tabs } })
  };
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const send = async () => {
    const reply = await app.dispatch(app.events.groupMessage({ text: routine, platform: 'qq-bot' }));
    assert.equal(reply.messages.length, 1);
    return inspectMessage(reply.messages[0].nodes);
  };
  const view = await send();
  assert.match(view.text, /状态：全部完成/);
  assert.match(view.text, /灵田浇灌 32 项[\s\S]+剩余待办 · 自选 17 项 · 进行中 4 项/);
  assert.doesNotMatch(view.text, /暂无成熟|没有可领取|跳过|后续页|快捷办理|任务0/);
  assert.deepEqual(view.commands, [due, '/任务面板', '/我', '/属性面板', '/查看主线', '/我的活动', '/商店']);
  assert.equal(requests.length, 1);
  data.plots = result({ message: '收割：暂无成熟灵植' });
  data.lease = result({ days: 3, spiritCrystal: 18000 });
  const claimed = await send();
  assert.match(claimed.text, /灵脉租契 3 天：灵晶 ×18,000/);
  assert.doesNotMatch(claimed.text, /本次无新增领取/);
  for (const lease of [{ state: 'unknown' }, result({ days: 3, spiritCrystal: 0 })]) {
    data.lease = lease;
    const pending = await send();
    assert.match(pending.text, /灵脉租契结果待核对/);
    assert.ok(pending.commands.includes('/我的权益 灵脉租契'));
    assert.ok(!pending.commands.includes('/灵脉租契 领取'));
    assert.match(pending.text, /剩余待办/);
  }
  data.lease = empty;
  const signed = await send();
  assert.doesNotMatch(signed.text, /灵脉租契/);
  assert.match(signed.text, /状态：暂无可领/);
  assert.match(signed.text, /已签：日常 · 本次无新增领取/);
  data.guild = { state: 'unavailable' };
  data.newcomer = { state: 'unavailable' };
  const unavailable = await send();
  assert.match(unavailable.text, /未开放或不适用：宗门活跃、新人历练/);
  assert.doesNotMatch(unavailable.text, /本次无新增领取|没有可自动/);
  data.guild = result({ daily: result({ claimed: [{ id: 1, threshold: 20, description: '' }], partial: true, message: '剩余领取失败：请稍后再试' }), weekly: empty });
  data.activity = result({ daily: settled, weekly: { state: 'unknown' } });
  const partial = await send();
  assert.match(partial.text, /周常活跃结果待核对[\s\S]+宗门日常部分已领，请稍后再试[\s\S]+日常活跃 10点：灵石×11[\s\S]+宗门日常 20点：已领取，明细未返回/);
  assert.doesNotMatch(partial.text, /本次无新增领取/);
  data.checkin = result({results: [
    { name: '宗门签到', status: 'skip', message: '未加入宗门' },
    { name: '日常签到', status: 'skip', message: '今日已签到' },
    { name: '登仙台签到', status: 'error', message: '查询失败' }
  ]});
  data.plots = result({message: '浇灌：结果未获确认\n除虫：结果未获确认\n除草：结果未获确认\n请核对灵田和记录，不重复整批操作。'});
  const mixed = await send();
  assert.match(mixed.text, /登仙台签到 · 查询失败[\s\S]+灵田浇灌、除虫、除草结果待核对/);
  assert.match(mixed.text, /已签：日常 · 签到跳过 1 项 · 宗门签到：未加入宗门/);
  assert.doesNotMatch(mixed.text, /已签：宗门|本次无新增领取/);
});

test('分类分页保留完整进度，刷新当前页，未开放项目只显示原因', async t => {
  const tabs = ['checkin', 'activity', 'cultivation', 'dungeon', 'guild', 'event', 'auto'].map(tabKey => ({
    tabKey, tabName: tabKey === 'activity' ? '活跃' : tabKey, visible: tabKey === 'activity', hasActionable: tabKey === 'activity',
    items: tabKey === 'activity' ? Array.from({ length: 8 }, (_, i) => ({
      label: '任务' + i, visible: true, statusText: i === 7 ? '尚未开放' : '1/2',
      status: i === 7 ? 'UNAVAILABLE' : 'ACTIONABLE', priority: i === 7 ? 40 : 10, command: '/任务' + i
    })) : []
  }));
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, { requestedTab: 'activity', view: { defaultTabKey: 'activity', tabs } }));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  for (const privateChat of [true, false]) {
    const options = { text: '/任务面板 活跃 2', platform: 'qq-bot' };
    const result = await app.dispatch(privateChat ? app.events.privateMessage(options) : app.events.groupMessage(options));
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, /已完成 0\/8 · 可办理 7 项/);
    assert.match(view.text, /第2\/2页/);
    assert.match(view.text, /尚未开放/);
    assert.ok(!view.commands.includes('/任务7'));
    for (const cmd of ['/任务6', '/任务面板 活跃 1', '/任务面板 活跃 2', '/任务面板 待办', '/任务面板']) assert.ok(view.commands.includes(cmd), cmd);
  }
  assert.deepEqual(requests.map(r => r.body.arguments), [{ tab: '活跃' }, { tab: '活跃' }]);
});
