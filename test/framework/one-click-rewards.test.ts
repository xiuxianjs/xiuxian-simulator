import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import first from '../../src/response/ranking/viewFirstRewards/res';
import monthly from '../../src/response/ranking/viewMonthlyRewards/res';
import panel from '../../src/response/taskPanel/res';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

const access = { canUseFifthLayerFeature: true, realmName: '炼气九层', isOpen: true, openStartDay: 2, openEndDay: 28, maxRank: 1999 };
for (const month of [false, true]) {
  const kind = month ? '月度' : '首通';

  for (const count of [0, 1, 2]) {
    test(`${kind}排名奖励有 ${count} 档可领时只展示适用的批领按钮`, async t => {
      const states = ['LOCKED', 'CLAIMED', ...Array(count).fill('CLAIMABLE')];
      const data = {
        ...access, hasClaimableReward: count > 0, userRank: 3, currentRank: 3, bestRank: 3,
        claimCount: 1, bestClaimRank: 3, claimStatus: count ? 'AVAILABLE' : 'ALL_CLAIMED',
        rewards: states.map((state, index) => {
          const ranking = [1, 3, 5, 10][index];

          return month
            ? { id: index + 1, rankingStart: ranking, rankingEnd: ranking, lingJing: 2, spiritStone: 4, state }
            : { ranking, description: '灵石 x4', state };
        })
      };
      const { app } = await gameFixture(t, req => businessEnvelope(req.bid, data));
      const event = { text: `/${kind}排名奖励`, platform: 'qq-bot' as const };

      for (const input of [app.events.privateMessage(event), app.events.groupMessage(event)]) {
        const result = await app.runHandler(month ? monthly : first, input);
        const message = result.messages[0];

        assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
        const view = inspectMessage(message.nodes);

        assert.equal(view.text.match(/灵石 x4/g)?.length, states.length);
        assert.match(view.text, /未达成/);
        assert.match(view.text, /已领取/);
        assert.equal(view.text.match(/可领取/g)?.length ?? 0, count + (month ? 0 : 1));
        assert.deepEqual(view.commands.filter(cmd => cmd.startsWith('/领取')), count ? [`/领取${kind}奖励 全部`] : []);
        assert.ok(view.commands.includes('/通天塔'));
      }
    });
  }
}

for (const empty of [false, true]) {
  test(empty ? '单页无任务不表示全局清空' : '任务面板只发出一个签到入口，保留未开放时段', async t => {
    t.mock.method(Math, 'random', () => 0.9);
    const tabs = ['checkin', 'activity', 'cultivation', 'dungeon', 'guild', 'master', 'companion', 'event', 'auto'].map(key => ({
      tabKey: key, tabName: key === 'checkin' ? '签到' : '修炼', visible: ['checkin', 'cultivation'].includes(key),
      hasActionable: !empty && key === 'checkin',
      items: empty || key !== 'checkin' ? [] : [
        { label: '可签到', statusText: '日常签到、新人签到、宗门签到', status: 'ACTIONABLE', priority: 10, visible: true, command: '/签到', actionLabel: '一键签到' },
        { label: '登仙台签到', statusText: '12:00-13:00', status: 'UNAVAILABLE', priority: 40, visible: true }
      ]
    }));
    const { app } = await gameFixture(t, req => businessEnvelope(req.bid, {
      requestedTab: 'checkin', view: { defaultTabKey: 'checkin', selection: { tabKey: 'checkin' }, tabs }
    }));
    const result = await app.runHandler(panel, app.events.privateMessage({ text: '/任务面板 签到', platform: 'qq-bot' }));
    const message = result.messages[0];

    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(message.nodes);

    assert.deepEqual(view.commands.filter(cmd => !cmd.startsWith('/任务面板') && (cmd.endsWith('签到') || cmd === '/一键日常')), empty ? [] : ['/一键日常']);
    if (empty) {
      assert.match(view.text, /本页暂无待办/);
    } else {
      assert.match(view.text, /一键日常/);
      assert.match(view.text, /12:00-13:00/);
    }
  });
}
