import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import end from '../../src/response/seclusion/end/res';
import info from '../../src/response/seclusion/info/res';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

const plan = { dungeonId: 12, dungeonName: '桃花镇', duration: 4, spiritCost: 24 };
const continueCommand = '/探索秘境 继续 #12 4';
const reference = `r1_1_ec_1_${'a'.repeat(24)}`;
const confirmCommand = `/探索秘境 确认 ${reference}`;
const access = { canUseSoulPath: true };

test('返程的两个按钮使用本条回执，退款也保留原定时长', async t => {
  let activePlan: typeof plan | (typeof plan & { reason: string }) | undefined = plan;
  const { app, requests } = await gameFixture(t, request =>
    businessEnvelope(request.bid, {
      access,
      result: {
        continue: activePlan,
        interrupted: true,
        spiritRefunded: true,
        penaltyApplied: false,
        settledHours: 0,
        refundedSpirit: 24,
        view: {
          kind: 'refunded', title: '提前返程', introText: '你提前返程，探索不足1小时。',
          penaltyText: '', expBonusText: '', pillCount: 0, rareDropTypeCount: 0, rareDropTotalCount: 0,
          showHuanHunDan: false, showYangShenDan: false, showRareDrops: false
        }
      }
    })
  );
  const event = () => app.events.groupMessage({ text: '/返程', platform: 'qq-bot' });
  const reply = await app.runHandler(end, event());
  const message = reply.messages[0];
  assert.equal(reply.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
  const view = inspectMessage(message.nodes);
  assert.match(view.text, /继续探索：4 小时 · 消耗精力 24/);
  assert.ok(view.commands.includes(continueCommand));
  assert.ok(view.commands.includes('/查看秘境'));
  assert.ok(!view.commands.includes('/元婴道途'));
  assert.equal(requests.length, 1);

  activePlan = undefined;
  const legacy = inspectMessage((await app.runHandler(end, event())).messages[0].nodes);
  assert.ok(legacy.commands.includes('/查看秘境'));
  assert.ok(!legacy.commands.includes(continueCommand));

  activePlan = { ...plan, reason: '原秘境已停止开放' };
  const blocked = inspectMessage((await app.runHandler(end, event())).messages[0].nodes);
  assert.match(blocked.text, /原秘境已停止开放/);
  assert.ok(!blocked.commands.includes(continueCommand));
});

test('继续与补精力确认的 QQ 载荷、成功气泡及退出入口', async t => {
  const { app, requests } = await gameFixture(t, request => {
    const args = request.body.arguments as { confirmationRef?: string };
    return businessEnvelope(request.bid, args.confirmationRef
      ? { access, code: 'OK', data: { dungeon: { id: 12, name: '桃花镇' }, record: { duration: 4, spiritCost: 24 }, usedPills: 1 } }
      : { access, code: 'SPIRIT_GAP', data: { plan, gap: { required: 24, available: 18, missing: 6, pills: 1, confirmationRef: reference } } });
  });
  const event = (text: string) => app.events.groupMessage({ text, platform: 'qq-bot' });
  const gap = inspectMessage((await app.runHandler(info, event(continueCommand))).messages[0].nodes);
  assert.match(gap.text, /需要：24 · 现有：18 · 还差：6/);
  assert.ok(gap.commands.includes(confirmCommand));
  assert.ok(gap.commands.includes('/查看秘境'));
  assert.deepEqual(requests[0].body.arguments, { action: 'continue', dungeonId: 12, duration: 4 });

  const started = inspectMessage((await app.runHandler(info, event(confirmCommand))).messages[0].nodes);
  assert.match(started.text, /探索秘境 · 已出发/);
  assert.match(started.text, /服用：精力丹 ×1/);
  assert.ok(started.commands.includes('/返程'));
  assert.ok(!started.commands.includes('/元婴道途'));
  assert.deepEqual(requests[1].body.arguments, { action: 'continue', confirmationRef: reference });

  const truncated = inspectMessage((await app.runHandler(info, event(confirmCommand.slice(0, -1)))).messages[0].nodes);
  assert.match(truncated.text, /参数无效/);
  assert.equal(requests.length, 2);
});

test('继续探索接受最大合法秘境编号与确认引用，拒绝越界和截断指令', async t => {
  const maxID = Number.MAX_SAFE_INTEGER;
  const longestReference = `r1_${'z'.repeat(13)}_ec_${'z'.repeat(13)}_${'a'.repeat(24)}`;
  const { app, requests } = await gameFixture(t, request =>
    businessEnvelope(request.bid, { access, code: 'CONTINUE_BLOCKED', data: { message: '原秘境已停止开放' } })
  );
  const run = (text: string) => app.runHandler(info, app.events.groupMessage({ text, platform: 'qq-bot' }));
  const maxIDCommand = `/探索秘境 继续 #${maxID} 12`;
  const maxRefCommand = `/探索秘境 确认 ${longestReference}`;
  assert.ok([...maxIDCommand].length <= 80 && [...maxRefCommand].length <= 80);
  await run(maxIDCommand);
  await run(maxRefCommand);
  assert.deepEqual(requests.map(request => request.body.arguments), [
    { action: 'continue', dungeonId: maxID, duration: 12 },
    { action: 'continue', confirmationRef: longestReference }
  ]);
  for (const text of [`/探索秘境 继续 #${maxID + 1} 12`, `${maxRefCommand} extra`, maxRefCommand.slice(0, -1)]) {
    const result = await run(text);
    assert.match(inspectMessage(result.messages[0].nodes).text, /参数无效/);
  }
  assert.equal(requests.length, 2);
});
