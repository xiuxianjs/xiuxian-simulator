import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

for (const label of ['月度', '首通']) {
  test(`通天塔${label}旧入口与异常批领只回奖励页`, async t => {
    let data: unknown;
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, data));
    await app.mount({ responseRouter: app.run(createGameRouter).router });
    for (const arg of ['错误', '全部', '1']) {
      data = arg === '错误' ? { outcome: 'param_error' } : {};
      const text = `/领取${label}奖励 ${arg}`;
      const result = await app.dispatch(app.events.groupMessage({ text, platform: 'qq-bot' }));
      assert.deepEqual(result.errors, []);
      const view = inspectMessage(result.messages[0].nodes);
      assert.match(view.text, arg === '错误' ? /参数错误/ : /领取结果待核对/);
      assert.ok(view.commands.includes(`/${label}排名奖励`));
      assert.ok(!view.commands.some(command => command.startsWith('/领取')));
    }
    assert.equal(requests.length, 3);
  });
}

for (const label of ['日常', '周常']) {
  test(`${label}活跃新旧入口缺失回执均仅引导查询`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, {}));
    await app.mount({ responseRouter: app.run(createGameRouter).router });
    const page = `/${label}活跃`;
    for (const text of [page, `/领取${label}活跃奖励 20`, `/领取全部${label}活跃奖励`, `/一键领取${label}活跃奖励`]) {
      const result = await app.dispatch(app.events.privateMessage({ text, platform: 'qq-bot' }));
      assert.deepEqual(result.errors, []);
      const view = inspectMessage(result.messages[0].nodes);
      assert.match(view.text, text === page ? /查看.*活跃失败/ : /领取结果待核对/);
      assert.ok(view.commands.includes(page));
      assert.ok(!view.commands.some(command => command.includes('领取')));
    }
    assert.equal(requests.length, 4);
  });
}
