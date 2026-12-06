import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createResult, ResultCode, shutdownLogger } from 'alemonjs';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture } from './fixture';

after(() => shutdownLogger());

type MessageNode = { type: string; value?: unknown; options?: { data?: string; type?: string } };
function flatten(nodes: MessageNode[]): MessageNode[] {
  return nodes.flatMap(node => Array.isArray(node.value) ? flatten(node.value as MessageNode[]) : [node]);
}

test('我的活动打开标准靶详情，试用未拥有模板后可发起配装挑战', async t => {
  const target = { realmName: '元婴中期', hp: 10000, physicalDefense: 500, magicDefense: 400 };
  const overrides = [{ kind: 'equipment', slot: 1, templateId: 481, name: '试用武器' }];
  const { app, requests } = await gameFixture(t, request => {
    switch (request.path.split('/').at(-1)) {
      case 'activity.hub':
        return businessEnvelope(request.bid, {
          limitedEvent: { activeCount: 0 },
          guildCompetition: { phase: 'INACTIVE' },
          access: { hasGuild: false, canAccessOverseasIsland: false },
          newcomerVisible: false,
          giftCodesVisible: false,
          guildSecretRealmWar: { phase: 'INACTIVE', activeStartAt: '', activeEndAt: '', maxAttackPerWeek: 0, remainingAttackCount: 0 }
        });
      case 'scarecrow.loadout-view': {
        const args = request.body.arguments as { slot?: number; kind?: string };

        return businessEnvelope(request.bid, {
          target,
          overrides: [],
          ...(args.kind ? { slots: [{ id: 1, name: '武器' }] } : {}),
          ...(args.slot ? { choices: [{ id: 481, name: '试用武器' }], page: 1, total: 2 } : {})
        });
      }
      case 'scarecrow.loadout-save':
        return businessEnvelope(request.bid, { target, overrides });
      case 'scarecrow.loadout-challenge':
        return businessEnvelope(request.bid, {
          target,
          overrides,
          rounds: 12,
          logId: 'scarecrow-simulation-test',
          summary: {
            totalDamage: 99, skillDamage: 99, buffDamage: 0, skills: [], totalSkillAttacks: 1,
            critCount: 0, critRate: 0, critRateText: '0.0', buffDamageShareText: '0.0',
            maxSingleDamage: 99, maxSingleDamageSkill: '普通攻击', maxSingleDamageRound: 1
          }
        });
      default:
        throw new Error(`unexpected request ${request.path}`);
    }
  });
  app.actions.on('message.send', () => [createResult(ResultCode.Ok, 'sent', { id: 'preview-receipt' })]);
  await app.mount({ responseRouter: app.run(createGameRouter).router }, undefined, 'xiuxian-game');

  const dispatch = async (message: string) => {
    const run = await app.dispatch(app.events.privateMessage({ platform: 'qq-bot', userId: 'scarecrow-player', text: message }));

    assert.deepEqual(run.errors, []);
    assert.equal(run.messages.length, 1, message);
    assert.equal(run.actions[run.messages[0].actionIndex].results?.[0].code, ResultCode.Ok);

    const nodes = flatten(run.messages[0].nodes as MessageNode[]);
    const buttons = nodes.filter(node => (node.type === 'MD.button' || node.type === 'Button') && node.options?.data?.startsWith('/')).map(node => node.options?.data ?? '');
    assert.ok(buttons.every(command => [...command].length <= 80));

    return { text: nodes.map(node => node.value ?? '').join(' '), buttons };
  };

  const activity = await dispatch('/我的活动');
  assert.ok(activity.buttons.includes('/稻草人'));
  const home = await dispatch('/稻草人');
  for (const button of ['/挑战稻草人', '/稻草人配装挑战', '/稻草人 配装', '/我的活动']) {
    assert.ok(home.buttons.includes(button), button);
  }
  assert.match(home.text, /元婴中期/);
  const settings = await dispatch('/稻草人 配装');
  assert.ok(settings.buttons.includes('/稻草人 配装 equipment'));
  const equipment = await dispatch('/稻草人 配装 equipment');
  assert.ok(equipment.buttons.includes('/稻草人 配装 equipment 1'));
  const candidates = await dispatch('/稻草人 配装 equipment 1');
  assert.ok(candidates.buttons.includes('/稻草人 配装 equipment 1 2'));
  assert.ok(candidates.buttons.includes('/稻草人 试用 equipment 1 481'));
  const saved = await dispatch('/稻草人 试用 equipment 1 481');
  assert.match(saved.text, /试用武器/);
  assert.deepEqual(requests.at(-1)?.body.arguments, { kind: 'equipment', slot: 1, templateId: 481 });
  const simulation = await dispatch('/稻草人配装挑战 12');
  assert.match(simulation.text, /试用武器/);
  assert.ok(simulation.buttons.includes('/稻草人配装挑战 12'));
  assert.deepEqual(requests.at(-1)?.body.arguments, { roundsText: '12' });
  assert.ok(requests.at(-1)?.path.endsWith('/scarecrow.loadout-challenge'));

  const invalid = await dispatch('/稻草人 试用 equipment 1 placeholderInput');
  assert.doesNotMatch(invalid.text, /placeholderInput/);
  assert.ok(invalid.buttons.includes('/稻草人 配装'));
});
