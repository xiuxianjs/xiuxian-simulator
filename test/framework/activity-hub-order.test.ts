import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import activity from '../../src/response/activity/res';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

const fishingBossEventId = 'fb_0123456789abcdef0123456789abcdef';
const personalCommands = [
  '/半月活动', '/新人狂欢', '/回归活动', '/日常活跃', '/我的奇遇', '/成就', '/邀请奖励',
  '/通天塔', '/妖塔', '/登天梯', '/稻草人', '/上古遗珍', '/垂钓 大赛',
  '/锻造委托', '/商运', '/珍宝楼', '/怡红院', '/万花坊',
  '/悬赏榜', '/追击榜', '/劫云榜', '/杀神榜', '/排行榜'
];

test('我的活动按用途排序并将当前垂钓奇遇置顶', async t => {
  const hub = {
    limitedEvent: { activeCount: 1 },
    guildSecretRealmWar: { phase: 'idle', activeStartAt: '', activeEndAt: '', maxAttackPerWeek: 0, remainingAttackCount: 0 },
    access: { hasGuild: false, canAccessOverseasIsland: false },
    newcomerVisible: true,
    giftCodesVisible: false,
    fishingBossEventId,
    pursuitAvailable: true,
    planeActivityVisible: true
  };
  const { app } = await gameFixture(t, request => businessEnvelope(request.bid, hub), 200, { wanhuafang: { enabled: true } });

  async function visibleRows(text: string, privateChat = true) {
    const event = privateChat ? app.events.privateMessage({ text, platform: 'qq-bot' }) : app.events.groupMessage({ text, platform: 'qq-bot' });
    const result = await app.runHandler(activity, event);
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const markdown = result.messages[0].nodes.flatMap(node => node.type === 'Markdown' ? node.value : []);
    return inspectMessage([{ type: 'Markdown', value: markdown.filter(node => node.type === 'MD.blockquote') }]).commands;
  }

  for (const command of ['/我的活动', '/个人活动', '/活动大厅']) {
    const [fishing, limited, ...rest] = await visibleRows(command);
    assert.equal(fishing, `/垂钓 奇遇 ${fishingBossEventId}`);
    assert.match(limited, /^\/(?:位面|时空)活动$/);
    assert.deepEqual(rest, personalCommands);
  }
  assert.deepEqual(await visibleRows('/宗门活动'), [
    '/宗门日常', '/宗门挖矿', '/祭祀祖师', '/宗门主线', '/宗门战备', '/灵脉攻防战', '/宗门商店'
  ]);

  hub.planeActivityVisible = false;
  hub.fishingBossEventId = '';
  hub.pursuitAvailable = false;
  assert.deepEqual(await visibleRows('/我的活动', false), personalCommands.filter(command => command !== '/追击榜' && command !== '/万花坊'));
});
