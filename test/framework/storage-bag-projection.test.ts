import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { parseRobotStoragePage } from '../../src/api/bot/inventory';
import materials from '../../src/response/storage/newBag/materials/res';
import props from '../../src/response/storage/newBag/props/res';
import { goTestFixture } from '../helpers/go-fixture.mjs';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => {
  mock.timers.reset();
  await shutdownLogger();
});

test('储物袋完整响应与精简响应渲染相同，翻页参数不带协议标志', async t => {
  const output = goTestFixture(['test', './internal/httpapi', '-run', '^TestRobotStorageBubblePage$', '-v', '-count=1'], {
    cwd: fileURLToPath(new URL('../../../xiuxian-game-server/', import.meta.url)), encoding: 'utf8'
  });
  for (const [op, handler, text] of [['props', props, '/储物袋 道具'], ['materials', materials, '/储物袋 材料']] as const) {
    const line = output.split('STORAGE_PAGE_PAIR ' + op + ' ')[1]?.split('\n')[0];
    assert.ok(line);
    const [full, page] = JSON.parse(line);
    const replies = [full, page];
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, replies.shift()));
    const render = async () => {
      const result = await app.runHandler(handler, app.events.groupMessage({ text, platform: 'qq-bot' }));
      assert.equal(result.messages.length, 1);
      const message = result.messages[0];
      assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
      assert.ok(inspectMessage(message.nodes).text.includes(full.items[0].name));

      return message.nodes;
    };
    assert.deepEqual(await render(), await render());
    assert.equal(requests.length, 2);
    for (const request of requests) {
      assert.ok(request.path.endsWith('/storage.' + op));
      assert.deepEqual(request.body.arguments, { args: [] });
    }
  }
});

test('精简储物袋保留上架、锁定和学习，阵盘必须有编号', async t => {
  const row = { id: 9, name: '铁剑图纸', type: 'prop', quantity: 1, listedQuantity: 3, isLocked: 1, gradeName: null, realmName: null,
    blueprint: true, capabilities: [{ kind: 'consume' }] };
  const page = { projection: 'bubble', activeSubcategory: 'other', page: 1, pageSize: 5, total: 1, items: [row], capabilities: [] };
  for (const patch of [{ listedQuantity: undefined }, { gradeName: 3 }, { id: Number.MAX_SAFE_INTEGER + 1 }, { capabilities: [{ kind: 'activateFormation' }] }]) {
    assert.throws(() => parseRobotStoragePage({ ...page, items: [{ ...row, ...patch }] }));
  }
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, page));
  const result = await app.runHandler(props, app.events.privateMessage({ text: '/储物袋 道具 其它', platform: 'qq-bot' }));
  const view = inspectMessage(result.messages[0].nodes);
  assert.ok(view.commands.includes('/消耗 铁剑图纸 1'));
  assert.match(view.text, /上架中：×3/);
  assert.match(view.text, /🔒/);
});
