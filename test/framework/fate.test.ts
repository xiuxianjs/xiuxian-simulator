import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import router from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';
import { parseFateReply } from '../../src/api/bot/fate';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => {
  mock.timers.reset();
  await shutdownLogger();
});

const reference = 'r1_3w5e11264sgsf_fr_mrzzzzzz_' + 'f'.repeat(24);
const confirm = '/改命 确认 ' + reference;
const accept = '/改命 接受 ' + reference;
test('改命预览到接受使用原引用，截断及超长消息不提交', async t => {
  const { app, requests } = await gameFixture(t, request => {
    const { mode } = request.body.arguments as { mode: string };
    const button = mode === 'preview' ? confirm : mode === 'confirm' ? accept : '/灵根';
    return businessEnvelope(request.bid, {
      title: '重塑灵根',
      heading: '',
      text: '消耗：混沌气息 1 缕',
      advice: [],
      buttons: [{ label: '继续', command: button }]
    });
  });
  await app.mount({ responseRouter: router });
  let command = '/改命 灵根';
  for (const [mode, next] of [
    ['preview', confirm],
    ['confirm', accept],
    ['accept', '/灵根'],
    ['confirm', accept]
  ]) {
    if (command === '/灵根') command = confirm;
    const r = await app.dispatch(app.events.privateMessage({ text: command, platform: 'qq-bot' }));
    assert.equal(r.messages.length, 1, command);
    const view = inspectMessage(r.messages[0].nodes);
    assert.ok(view.commands.includes(next), JSON.stringify(view));
    assert.ok(view.text.includes('混沌气息'));
    assert.equal(requests.at(-1)?.path, '/api/v2/robot/business/fate.command');
    assert.deepEqual(requests.at(-1)?.body.arguments, mode === 'preview' ? { mode, category: '灵根', source: 'panel' } : { mode, reference });
    command = next;
  }
  const before = requests.length;
  for (const text of [confirm.slice(0, -1), confirm + 'X'.repeat(80)]) await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
  assert.equal(requests.length, before);
  const msg = (command: string) => ({ title: '', heading: '', text: '', advice: [], buttons: [{ label: '确认', command }] });
  assert.doesNotThrow(() => parseFateReply(msg('灵'.repeat(80))));
  assert.throws(() => parseFateReply(msg('灵'.repeat(81))));
  assert.ok([...confirm].length <= 80);
  t.diagnostic(`确认按钮 ${[...confirm].length} 字符，${Buffer.byteLength(confirm)} 字节`);
});

test('天赋主页逐项指定，候选按钮只提交对应分类与编号', async t => {
  const { app, requests } = await gameFixture(t, req => {
    if (req.path.endsWith('talents.query'))
      return businessEnvelope(req.bid, {
        granted: true,
        rulesVersion: 1,
        fate: { line: '持有：逆命水 12 瓶', pending: false },
        talents: ['修行', '生活', '战斗'].map((category, i) => ({
          category,
          code: ['X21', 'S21', 'Z23'][i],
          name: '示例',
          description: '加成',
          enabled: true,
          implemented: true
        }))
      });
    return businessEnvelope(req.bid, {
      title: '战斗天赋候选',
      heading: '',
      text: '指定天赋',
      buttons: [],
      advice: [],
      blocks: [{ text: '洞察先机', quoted: true, inlineButtons: [{ label: '选择洞察先机', command: '/改命 指定 战斗 Z25' }] }]
    });
  });
  await app.mount({ responseRouter: router });
  for (const [text, next] of [
    ['/天赋', '/改命 指定 战斗'],
    ['/改命 指定 战斗', '/改命 指定 战斗 Z25'],
    ['/改命 指定 战斗 Z25', '/改命 指定 战斗 Z25']
  ]) {
    const r = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
    const view = inspectMessage(r.messages[0].nodes);
    assert.ok(view.commands.includes(next), JSON.stringify(view));
  }
  assert.deepEqual(requests.at(-1)?.body.arguments, { mode: 'preview', category: '战斗', target: 'Z25', source: 'panel' });
});

test('灵根面板保留培养入口，待选只显示继续，旧响应不展示付费动作', async t => {
  let n = 0;
  const { app } = await gameFixture(t, req => {
    const fate = [undefined, { line: '持有：混沌气息 8缕 · 保底 12/30', pending: false }, { line: '持有：混沌气息 7缕 · 保底 13/30', pending: true }][n++];
    return businessEnvelope(req.bid, {
      granted: true,
      title: '金木水火·上品',
      quality: 2,
      qualityName: '上品',
      cultivation: 868,
      stagePoints: 368,
      stageTarget: 1200,
      overflow: 0,
      bonusPercent: 24,
      nextBonusPercent: 34,
      nextQualityName: '极品',
      requiredRealmName: '元婴初期',
      canFeed: true,
      canPromote: false,
      meditationActive: false,
      activeMeditationBonusPercent: 0,
      message: '',
      fate
    });
  });
  await app.mount({ responseRouter: router });
  for (const command of ['', '/改命 灵根', '/改命 继续 灵根']) {
    const r = await app.dispatch(app.events.privateMessage({ text: '/我的灵根', platform: 'qq-bot' }));
    const view = inspectMessage(r.messages[0].nodes);
    assert.ok(view.commands.includes('/灵根材料'), JSON.stringify(view));
    assert.deepEqual(
      view.commands.filter(x => x.startsWith('/改命')),
      command ? [command] : []
    );
  }
});

test('储物袋按服务端能力展示绑定道具入口', async t => {
  const { app } = await gameFixture(t, req => {
    assert.equal(req.path, '/api/v2/robot/business/storage.props');
    return businessEnvelope(req.bid, {
      activeSubcategory: 'bag-other',
      pagination: { page: 1, pageSize: 5, total: 2, totalPages: 1 },
      capabilities: [{ kind: 'viewProfile' }],
      playerStageLevel: 2,
      items: ['混沌气息', '逆命水'].map((name, i) => ({
        id: i + 1,
        userItemId: i + 1,
        itemId: i + 1,
        name,
        type: 'prop',
        subtype: 'other',
        quantity: 2,
        listedQuantity: 0,
        isLocked: 0,
        stackMax: 9999,
        permission: 0,
        isStackable: true,
        grade: null,
        realm: null,
        effect: null,
        capabilities: [{ kind: i ? 'changeTalent' : 'reshapeRoot' }, { kind: 'lock' }, { kind: 'viewDetail' }]
      }))
    });
  });
  await app.mount({ responseRouter: router });
  const r = await app.dispatch(app.events.privateMessage({ text: '/储物袋 道具 其他', platform: 'qq-bot' }));
  const view = inspectMessage(r.messages[0].nodes);
  for (const command of ['/改命 灵根 背包', '/天赋']) assert.ok(view.commands.includes(command), JSON.stringify(view));
});
