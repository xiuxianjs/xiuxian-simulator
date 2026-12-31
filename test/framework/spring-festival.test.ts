import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createResult, ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { BrowserManager } from 'jsxp';
import { openingImages } from '../../src/response/springFestival/openingImages';
import pay from '../../src/response/recharge/pay/res';
import spring from '../../src/response/springFestival/res';
import { businessEnvelope, gameFixture } from './fixture';

after(async () => {
  await shutdownLogger();
});

test('新春群聊和私聊只投递一个气泡，选择按钮、分页和返回均可用', async t => {
  const data = {
    title: '旧事 · 梅花灯',
    lines: ['进度：2/9'],
    buttons: Array.from({ length: 7 }, (_, i) => ({ label: '查看', command: '/新春 旧事 ' + (8 + i) })),
    back: '/新春',
    week: 2,
    weeks: 3
  };
  const { app } = await gameFixture(t, request => {
    assert.ok(request.path.endsWith('/activity.spring'));
    return businessEnvelope(request.bid, data);
  });
  for (const makeEvent of [app.events.groupMessage, app.events.privateMessage]) {
    const result = await app.runHandler(spring, makeEvent({ text: '/新春 图鉴 2', platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(message.nodes);
    for (const command of ['/新春', '/新春 图鉴 1', '/新春 图鉴 3', ...data.buttons.map(b => b.command)]) {
      assert.ok(view.commands.includes(command), command);
    }
    assert.ok(view.commands.every(command => [...command].length <= 80));
  }
});

test('群聊和私聊均能主动查看本人年报，图片发送失败时保留文字版', async t => {
  const data = { title: '2026 · 修仙年报', lines: ['签到：357 天', '垂钓收竿：628 次', '炼丹记录：192 次', '锻造记录：86 次', '秘境历练：315 次', '宗门签到：72 天', '主线挑战：18 次', '主线扫荡：183 次', '来源未标记：105 次', '挑战三星：7 关', '年内初识：3 人', '年度关键词：闲钓江湖', '关键词依据：入选玩法活跃 110 天 · 至少 12 天', '年内首次：03.04 · 结交新道友'], buttons: [], back: '/新春', art: 'report' };
  let fallback = false;
  let sparse = false;
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, sparse
    ? { ...data, lines: ['签到：2 天', '主线挑战：1 次'] }
    : data));

  const picture = Buffer.from('spring-report');

  const capture = t.mock.method(BrowserManager.prototype, 'render', async (_html, _options) => fallback ? null : picture);
  for (const make of [app.events.groupMessage, app.events.privateMessage]) {
    for (const mode of [0, 1, 2, 3]) {
      fallback = mode >= 2;
      sparse = mode % 2 === 1;
      const result = await app.runHandler(spring, make({ text: '/新春 年报', platform: 'qq-bot' }));
      assert.equal(result.messages.length, 1);
      const nodes = result.messages[0].nodes;
      const [html, options] = capture.mock.calls.at(-1)!.arguments;
      assert.equal(options?.selector, '#root');
      if (sparse) {
        assert.doesNotMatch(html, /<section class="keywords">/);
        assert.match(html, /主线挑战/);
      } else {
        assert.match(html, /同门知交/);
        for (const label of ['主线挑战','主线扫荡','来源未标记','挑战三星','年内初识','闲钓江湖','至少 12 天']) {
          assert.ok(html.includes(label), label);
        }
        assert.match(html, /03\.04.*你认识了一位新道友/s);
        assert.doesNotMatch(html, /珍宝楼买入/);
      }
      assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);

      if (fallback) {
        assert.match(inspectMessage(nodes).text, sparse ? /签到：2 天/ : /签到：357 天/);
      } else {
        assert.ok(nodes.some(n => n.type === 'Image' && n.value === 'base64://' + picture.toString('base64')));
      }
    }
  }
  assert.ok(requests[0].body.channelId);
});

test('群里查券、查使用记录和购买套餐只提示私聊，不发起支付请求', async t => {
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, {}));

  for (const text of ['/我的优惠券', '/我的优惠券 记录', '/充值购买 1', '/充值购买 1 除夕券']) {
    const result = await app.runHandler(pay, app.events.groupMessage({ text, platform: 'qq-bot' }));

    assert.equal(result.messages.length, 1);
    assert.match(inspectMessage(result.messages[0].nodes).text, /请在机器人私聊中查看优惠券或购买套餐/);
  }
  assert.equal(requests.length, 0);
});

test('拒绝超过八十字符的伪造购买指令', async t => {
  const data = {
    title: '年货',
    lines: ['状态：可选'],
    buttons: [{ label: '确认购买', command: '/新春 购买 r1_' + 'a'.repeat(70) + '_nys_123_0123456789abcdef01234567' }],
    back: '/新春'
  };
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  const result = await app.runHandler(spring, app.events.groupMessage({ text: '/新春 年货', platform: 'qq-bot' }));
  assert.ok(result.messages.every(m => !inspectMessage(m.nodes).commands.some(c => c.includes('购买'))));
});

test('原玩法回执合并一次新春提示，无额外群消息', async t => {
  const panel = { title: '收竿', lines: ['收获：锦鲤'], buttons: [], back: '/新春' };
  const { app } = await gameFixture(t, r => ({ ...businessEnvelope(r.bid, panel), springHint: '新春：梅花灯已记，周礼可查 · 可预看冰装' }));
  const result = await app.runHandler(spring, app.events.groupMessage({ text: '/新春', platform: 'qq-bot' }));

  assert.equal(result.messages.length, 1);
  const view = inspectMessage(result.messages[0].nodes);

  assert.ok(view.commands.includes('/新春 九灯'));
  assert.equal(view.text.split('可预看冰装').length, 2);
});

test('新春回归首页解锁满九个入口仍保留三项快捷操作，拒绝不合法的头部指令', async t => {
  const actions = (names: string[]) => names.map(name => ({ label: name, command: '/新春 ' + name }));
  const data = {
    title: '仙岁长歌',
    lines: ['已办可回看'],
    header: actions(['旧事 63', '回执 9', '旧事 42']),
    buttons: actions(['九灯', '年街', '福利', '图鉴', '节俗', '年报', '年货', '接力', '年画']),
    back: '/我的活动'
  };
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  for (const make of [app.events.privateMessage, app.events.groupMessage]) {
    const result = await app.runHandler(spring, make({ text: '/新春', platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const view = inspectMessage(result.messages[0].nodes);
    for (const action of [...data.header, ...data.buttons]) {
      assert.ok(view.commands.includes(action.command), action.label);
    }
  }
  data.header[0].command = '/未知指令';
  const result = await app.runHandler(spring, app.events.groupMessage({ text: '/新春', platform: 'qq-bot' }));
  const rejected = inspectMessage(result.messages[0].nodes);
  assert.match(rejected.text, /新春菜单已更新/);
  assert.ok(rejected.commands.includes('/新春'));
  assert.ok(!rejected.commands.includes('/未知指令'));
});

test('新春首页把当日操作、周礼与补办分段，保留服务端额外提示', async t => {
  const data = {
    title: '仙岁长歌 · 封卷传灯',
    lines: ['时间：02.27', '进度：0/9 灯', '今日：传灯', '周礼：灵晶1688、灵石10万、精力丹和元力丹各9', '本周加赠：高级功法残页×6',
      '九灯可点9盏 · 节日历待办12项 · 02.27 截止', '新春券：已结束', '下一份：再亮3灯得装备自选'],
    header: [{ label: '今日节俗', command: '/新春 旧事 63' }],
    buttons: [{ label: '九灯', command: '/新春 九灯' }],
    back: '/我的活动'
  };
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  const result = await app.runHandler(spring, app.events.groupMessage({ text: '/新春', platform: 'qq-bot' }));
  const { text, commands } = inspectMessage(result.messages[0].nodes);

  assert.match(text, /今日：传灯.*进度：0.*丹药：精力丹和元力丹各9.*本周加赠：高级功法残页×6.*下一份：.*九灯可点9盏.*期限：02.27.*新春券：已结束/su);
  assert.ok(commands.includes('/新春 旧事 63') && commands.includes('/新春 九灯'));
});

test('开街图与地点选择同一气泡，图片不可用仍可挂灯', async t => {
  const data = {
    title: '仙岁长歌 · 雪夜开街', opening: '开街', welcome: { label: '领开街见面礼', command: '/新春 开街礼' },
    lines: ['本服：0 盏', '见面礼：灵晶×1888、藏宝图×5、洗涤石×5、精力丹×5、元力丹×5', '今日：选一处挂灯'],
    header: ['山门', '渡口', '长街'].map((place, i) => ({ label: '挂在' + place, command: '/新春 参与 1 ' + (i + 1) })),
    buttons: [{ label: '年街', command: '/新春 年街' }], back: '/我的活动'
  };
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, data));
  let rejectImage = false;

  app.actions.on('message.send', request => [
    createResult(rejectImage && JSON.stringify(request.payload.params.format).includes('MD.image') ? ResultCode.Fail : ResultCode.Ok, 'Test receipt', null)
  ]);
  for (const [place, url] of Object.entries(openingImages)) {
    data.opening = place;
    const result = await app.runHandler(spring, app.events.groupMessage({ text: '/新春', platform: 'qq-bot' }));

    assert.equal(result.messages.length, 1);
    const nodes = result.messages[0].nodes;

    assert.ok(JSON.stringify(nodes).includes(url));
    assert.ok(!inspectMessage(nodes).text.includes(data.title));
    for (const action of [data.welcome, ...data.header, ...data.buttons]) {
      assert.ok(inspectMessage(nodes).commands.includes(action.command));
    }
  }
  rejectImage = true;
  const failed = await app.runHandler(spring, app.events.groupMessage({ text: '/新春', platform: 'qq-bot' }));

  assert.equal(failed.messages.length, 2);
  const fallback = failed.messages[1].nodes;

  assert.ok(!JSON.stringify(fallback).includes('MD.image'));
  assert.ok(inspectMessage(fallback).text.includes(data.title));
  for (const action of [data.welcome, ...data.header, ...data.buttons]) {
    assert.ok(inspectMessage(fallback).commands.includes(action.command));
  }
  assert.match(inspectMessage(fallback).text, /见面礼：灵晶×1888/);
  assert.match(inspectMessage(fallback).text, /丹药：精力丹×5、元力丹×5/);
  data.welcome.command = '/新春 传火';
  const invalid = await app.runHandler(spring, app.events.groupMessage({ text: '/新春', platform: 'qq-bot' }));
  assert.match(inspectMessage(invalid.messages[0].nodes).text, /新春菜单已更新/);
});

test('新春每行只展示一个预填入口及介绍，子页不重复同级玩法', async t => {
  const treasure = { label: '开街寻宝', command: '/新春 开街寻宝' };
  const panel = {
    title: '仙岁长歌', back: '/我的活动', lines: ['进度：1/9 灯'],
    header: [{ label: '今日节俗', command: '/新春 旧事 3' }],
    fair: [treasure, { label: '抽吉签', command: '/新春 吉签' }, { label: '灯火礼', command: '/新春 灯火礼' }],
    homeLinks: [{ label: '我的锦鲤', command: '/新春 锦鲤' }],
    buttons: [treasure, { label: '九灯', command: '/新春 九灯' }]
  };
  const child = {
    title: '开街寻宝 · 集年货', back: '/新春', lines: ['年货：1/5'],
    buttons: [{ label: '抽吉签', command: '/新春 吉签' }, { label: '垂钓', command: '/垂钓' }, { label: '灯火礼', command: '/新春 灯火礼' }]
  };
  let current: typeof panel | typeof child = panel;
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, current));
  const send = async (text: string) => {
    const result = await app.runHandler(spring, app.events.groupMessage({ text, platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    assert.equal(result.actions[result.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);
    return result.messages[0].nodes;
  };
  const nodes = await send('/新春');
  const view = inspectMessage(nodes);
  assert.ok(view.commands.includes('/新春 锦鲤'));
  let count = 0;
  for (const node of nodes) {
    if (node.type !== 'Markdown') continue;
    for (const item of node.value) {
      if (item.type !== 'MD.button' || !item.options?.data?.startsWith('/新春 ')) continue;
      assert.equal(item.options.autoEnter, false);
      count++;
    }
  }
  assert.match(view.text, /日常与节俗\n‹今日节俗›.*\n‹开街寻宝›.*\n‹抽吉签›.*\n\n点灯祈福\n‹灯火礼›.*\n‹九灯›.*\n\n收藏与回顾\n‹我的锦鲤›/u);
  assert.doesNotMatch(view.text, /年街互动|福利与年货/u);
  assert.equal(count, 6);
  assert.equal(view.commands.filter(x => x === treasure.command).length, 1);
  assert.match(view.text, /开街寻宝.*——做日常集年货/u);
  assert.match(view.text, /抽吉签.*——抽取今日吉签/u);
  current = child;
  const page = inspectMessage(await send(treasure.command));
  assert.deepEqual(page.commands.filter(value => value === '/垂钓' || value.startsWith('/新春')), ['/垂钓', '/新春']);
});
