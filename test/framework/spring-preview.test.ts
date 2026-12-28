import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { businessEnvelope, gameFixture } from './fixture';
after(async () => {
  await shutdownLogger();
});
test('服务端真实结算回执与机器人入口对照', { skip: !process.env.SPRING_CHECK }, async t => {
  const base = process.env.SPRING_CHECK;
  const scratchRoot = fileURLToPath(new URL('../../.tmp/', import.meta.url));
  mkdirSync(scratchRoot, { recursive: true });
  const scratch = mkdtempSync(join(scratchRoot, 'spring-artifact-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const output = join(scratch, 'lib');
  execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
    import { initConfig, getOptions, buildAndRun } from 'lvyjs';
    await initConfig();
    getOptions().build.dir = process.argv[1];
    await buildAndRun();
  `, output], { cwd: fileURLToPath(new URL('../../', import.meta.url)), maxBuffer: 8 * 1024 * 1024 });
  const { default: activity } = await import(pathToFileURL(join(output, 'response/activity/res.js')).href);
  const { default: spring } = await import(pathToFileURL(join(output, 'response/springFestival/res.js')).href);
  const { default: pay } = await import(pathToFileURL(join(output, 'response/recharge/pay/res.js')).href);
  const log = readFileSync(base + '/backend', 'utf8');
  const panels = JSON.parse(log.split('SPRING_TEST_PANELS=')[1].split('\n')[0]);
  const returning = JSON.parse(log.split('SPRING_RETURN_PANELS=')[1]?.split('\n')[0] ?? '[]');
  const opening = JSON.parse(log.split('OPENING_SAMPLES=')[1]?.split('\n')[0] ?? '[]');
  const koi = JSON.parse(log.split('KOI_SAMPLES=')[1]?.split('\n')[0] ?? '[]');
  const relay = JSON.parse(log.split('OPENING_RELAY_SAMPLES=')[1]?.split('\n')[0] ?? '[]');
  const fair = JSON.parse(log.split('FAIR_SAMPLES=')[1]?.split('\n')[0] ?? '[]');
  const history = JSON.parse(log.split('FAIR_HISTORY_SAMPLES=')[1]?.split('\n')[0] ?? '[]');
  const hub = {
    guildSecretRealmWar: { phase: 'INACTIVE', activeStartAt: '', activeEndAt: '', maxAttackPerWeek: 0, remainingAttackCount: 0 },
    access: { hasGuild: false },
    newcomerVisible: false,
    giftCodesVisible: false
  };
  let panel: unknown;
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, panel));
  const all: unknown[] = [];
  const directory = new Set<string>();
  for (const page of [...panels, ...returning, ...fair]) {
    if (page.back !== '/我的活动') continue;
    for (const { command } of [...page.buttons, ...(page.fair ?? []), ...(page.welcome ? [page.welcome] : [])]) {
      if (command.split(' ').length <= 2) directory.add(command);
    }
  }
  for (const [i, data] of [hub, { ...hub, springVisible: true }, ...panels, ...returning, ...opening, ...koi, ...relay, ...fair, ...history].entries()) {
    panel = data;
    const result = await app.runHandler(i < 2 ? activity : spring, app.events.groupMessage({ text: i < 2 ? '/我的活动' : '/新春', platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const msg = result.messages[0];
    assert.equal(result.actions[msg.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(msg.nodes);
    if (i < 2) {
      assert.equal(view.commands.includes('/新春'), i === 1);
    } else {
      if (data.opening || data.koi) {
        assert.ok(JSON.stringify(msg.nodes).includes('MD.image'), data.title);
      } else {
        assert.ok(view.text.includes(data.title), data.title);
      }
      if (data.buttons.some((b: { command: string }) => b.command === '/新春 年报')) {
        assert.match(view.text, /晒年报/);
        assert.doesNotMatch(view.text, /私聊年报/);
      }
      const home = data.back === '/我的活动';
      const common = new Set(directory);
      for (const link of data.homeLinks ?? []) {
        common.add(link.command);
        if (home) assert.ok(view.commands.includes(link.command), link.label);
      }
      for (const b of [...(data.header ?? []), ...(data.fair ?? []), ...data.buttons, ...(data.welcome ? [data.welcome] : [])]) {
        if (!home && common.has(b.command) && data.back !== b.command) {
          assert.ok(!view.commands.includes(b.command), b.label);
        } else {
          assert.ok(view.commands.includes(b.command), b.label);
        }
      }
    }
    all.push(msg.nodes);
  }
  const restored = all.splice(all.length - history.length);
  writeFileSync(base + '/history.json', JSON.stringify(restored));
  const coupons = JSON.parse(log.split('COUPON_SEVEN_SAMPLES=')[1]?.split('\n')[0] ?? '[]');
  const couponViews: unknown[] = [];
  const commands = ['/我的优惠券', '/我的优惠券', '/充值购买 1', '/充值购买 1 除夕券', '/我的优惠券 记录'];

  for (const [i, data] of coupons.entries()) {
    panel = data;
    const text = commands[i].replace('购买 1', '购买 ' + data.quote.Offer.Package);
    const result = await app.runHandler(pay, app.events.privateMessage({ text, platform: 'qq-bot' }));
    const nodes = result.messages[0].nodes;
    const view = inspectMessage(nodes);

    assert.match(view.text, [/开街9折券/, /除夕7折券.*初一8折券/s, /推荐：除夕7折券.*453\.60/s, /已选除夕7折券.*194\.40.*453\.60/s, /除夕7折.*已使用/s][i]);
    if (i === 2) {
      for (const token of ['除夕券', '初一券', '八折']) {
        assert.ok(view.commands.includes('/充值购买 ' + data.quote.Offer.Package + ' ' + token), token);
      }
    }
    couponViews.push(nodes);
  }
  writeFileSync(base + '/couponViews.json', JSON.stringify(couponViews));
  const coupon = await app.runHandler(pay, app.events.groupMessage({ text: '/我的优惠券', platform: 'qq-bot' }));
  assert.match(inspectMessage(coupon.messages[0].nodes).text, /机器人私聊/);
  writeFileSync(base + '/coupon.json', JSON.stringify(coupon.messages[0].nodes));
  writeFileSync(base + '/opening.json', JSON.stringify(all.slice(panels.length + 2 + returning.length, panels.length + 2 + returning.length + opening.length)));
  writeFileSync(base + '/koi.json', JSON.stringify(all.slice(panels.length + 2 + returning.length + opening.length, all.length - relay.length - fair.length)));
  writeFileSync(base + '/relay.json', JSON.stringify(all.slice(all.length - relay.length - fair.length, all.length - fair.length)));
  writeFileSync(base + '/fair.json', JSON.stringify(all.slice(all.length - fair.length)));
  writeFileSync(base + '/nodes.json', JSON.stringify(all.slice(0, panels.length + 2)));
  writeFileSync(base + '/returning.json', JSON.stringify(all.slice(panels.length + 2, panels.length + 2 + returning.length)));
});
