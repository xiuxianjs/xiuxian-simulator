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
  const panels = JSON.parse(
    readFileSync(base + '/backend', 'utf8')
      .split('SPRING_TEST_PANELS=')[1]
      .split('\n')[0]
  );
  const hub = {
    guildSecretRealmWar: { phase: 'INACTIVE', activeStartAt: '', activeEndAt: '', maxAttackPerWeek: 0, remainingAttackCount: 0 },
    access: { hasGuild: false },
    newcomerVisible: false,
    giftCodesVisible: false
  };
  let panel: unknown;
  const { app } = await gameFixture(t, r => businessEnvelope(r.bid, panel));
  const all: unknown[] = [];
  for (const [i, data] of [hub, { ...hub, springVisible: true }, ...panels].entries()) {
    panel = data;
    const result = await app.runHandler(i < 2 ? activity : spring, app.events.groupMessage({ text: i < 2 ? '/我的活动' : '/新春', platform: 'qq-bot' }));
    assert.equal(result.messages.length, 1);
    const msg = result.messages[0];
    assert.equal(result.actions[msg.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(msg.nodes);
    if (i < 2) {
      assert.equal(view.commands.includes('/新春'), i === 1);
    } else {
      assert.ok(view.text.includes(data.title), data.title);
      for (const b of data.buttons) {
        assert.ok(view.commands.includes(b.command), b.label);
      }
    }
    all.push(msg.nodes);
  }
  writeFileSync(base + '/nodes.json', JSON.stringify(all));
});
