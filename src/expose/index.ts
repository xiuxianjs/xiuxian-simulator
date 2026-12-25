import { followGoals } from './follow-goals';
import { gamePublisher } from './market-events';
import { Expose } from 'alemonjs';
import { conversationLifecycle } from '../agent-play/lifecycle';
import { getBackendAttributePanel } from '../api/bot/attribute-panel';
import { getBackendBattleTemplates } from '../api/bot/battle-templates-query';
import { getBackendInventory } from '../api/bot/inventory';
import { authorize, currentPlayer } from './access';
import { achievementActions } from './achievement-actions';
import { activityActions } from './activity-actions';
import { adventureActions } from './adventure-actions';
import { attributesSchema } from './attributes';
import { bagQueryActions } from './bags';
import { baoluActions } from './baolu-actions';
import { baseDataActions } from './base-data-actions';
import { battleActions } from './battle-actions';
import { battleMemoryActions } from './battle-memory-actions';
import { bodyTrainingActions } from './body-training-actions';
import { bountyActions } from './bounty-actions';
import { caveActions } from './cave-actions';
import { caveSocialActions } from './cave-social-actions';
import { commonActions } from './common-actions';
import { commonQueryActions } from './common-queries';
import { companionActions } from './companion-actions';
import { craftingActions } from './crafting-actions';
import { cultivationActions } from './cultivation-actions';
import { dailyLifeActions } from './daily-life-actions';
import { decompositionActions } from './decomposition-actions';
import { encounterActions } from './encounter-actions';
import { encyclopediaActions } from './encyclopedia-actions';
import { bindExecutionPolicies } from './execution-policy';
import { explorationActions } from './exploration-actions';
import { feedbackActions } from './feedback-actions';
import { fishingActions } from './fishing-actions';
import { fishingCurrentActions } from './fishing-current-actions';
import { forgeOrderActions } from './forge-order-actions';
import { friendActions } from './friend-actions';
import { glossaryActions } from './glossary-actions';
import { groupBenefitActions } from './group-benefit-actions';
import { growthActions } from './growth-actions';
import { guidanceFlowActions } from './guidance-flow';
import { guildActions } from './guild-actions';
import { guildBuildingActions } from './guild-building-actions';
import { guildContentActions } from './guild-content-actions';
import { guildInformationActions } from './guild-information-actions';
import { guildLeaveActions } from './guild-leave-actions';
import { guildMembershipActions } from './guild-membership-actions';
import { guildRedPacketActions } from './guild-red-packet-actions';
import { guildRoutineActions } from './guild-routine-actions';
import { guildStorylineActions } from './guild-storyline-actions';
import { itemActions } from './item-actions';
import { loadoutActions } from './loadout-actions';
import { marketActions } from './market-actions';
import { masterActions } from './master-actions';
import { membershipActions } from './membership-actions';
import { mingwuActions } from './mingwu-actions';
import { newcomerActions } from './newcomer-actions';
import { onboardingActions } from './onboarding-actions';
import { peiyuanActions } from './peiyuan-actions';
import { personalHistoryActions } from './personal-history-actions';
import { pkActions } from './pk-actions';
import { pkBattleActions } from './pk-battle-actions';
import { professionActions } from './profession-actions';
import { profileActions } from './profile-actions';
import { publicTribulationActions } from './public-tribulation-actions';
import { pvpActions } from './pvp-actions';
import { inventorySchema, projectInventory, projectTemplates, templatesSchema } from './queries';
import { rankingActions } from './ranking-actions';
import { rechargeCatalogActions } from './recharge-catalog-actions';
import { recycleActions } from './recycle-actions';
import { referralActions } from './referral-actions';
import { registrationActions } from './registration-actions';
import { returnRewardsActions } from './return-rewards-actions';
import { rewardActions } from './reward-actions';
import { rivalryActions } from './rivalry-actions';
import { scarecrowActions } from './scarecrow-actions';
import { inquiry } from './inquiry';
import { scheduledHarvest } from './scheduled-harvest';
import { project } from './schema';
import { secretRealmActions } from './secret-realm-actions';
import { settingsActions } from './settings-actions';
import { shopActions } from './shop-actions';
import { shopRaidActions } from './shop-raid-actions';
import { skillActions } from './skill-actions';
import { soulActions } from './soul-actions';
import { soulArtifactActions } from './soul-artifact-actions';
import { spiritPetActions } from './spirit-pet-actions';
import { spiritRootActions } from './spirit-root-actions';
import { storageLockActions } from './storage-lock-actions';
import { storylineActions } from './storyline-actions';
import { supplementaryActions } from './supplementary-actions';
import { talentActions } from './talent-actions';
import { taskActions } from './task-actions';
import { taskHomeActions } from './task-home-actions';
import { taskInventoryActions } from './task-inventory-actions';
import { teamActions } from './team-actions';
import { templateActions } from './template-actions';
import { tianjiaoActions } from './tianjiao-actions';
import { tianshuActions } from './tianshu-actions';
import { tongtianActions } from './tongtian-actions';
import { treasureActions } from './treasure-actions';
import { tribulationActions } from './tribulation-actions';
import { wudaoActions } from './wudao-actions';

export const GAME_EXPOSE_PROTOCOL = 'xiuxian.player.v1';

const capabilityCard = { displayName: '修仙模拟器', entryCommand: '/修仙帮助' };

export const gameExpose = gamePublisher
  .provide(conversationLifecycle)
  .provide(scheduledHarvest)
  .provide(followGoals)
  .provide(inquiry)
  .provide({
    ...capabilityCard,
    name: GAME_EXPOSE_PROTOCOL,
    version: '1.329.0',
    description:
      '修仙游戏：玩法说明、角色注册、修炼、探索、炼丹、宗门和分支教学。先按需读取 get_conversation_contract 的入门说明和能力入口，再查对应玩法；身份、准入和结算由服务端校验。',
    actions: {
      ...guidanceFlowActions,
      ...membershipActions,
      ...tianshuActions,
      ...battleMemoryActions,
      ...personalHistoryActions,
      ...baoluActions,
      ...activityActions,
      ...referralActions,
      ...profileActions,
      ...registrationActions,
      ...onboardingActions,
      ...wudaoActions,
      ...talentActions,
      ...explorationActions,
      ...storageLockActions,
      ...guildBuildingActions,
      ...guildContentActions,
      ...guildInformationActions,
      ...guildLeaveActions,
      ...guildRedPacketActions,
      ...professionActions,
      ...forgeOrderActions,
      ...returnRewardsActions,
      ...soulArtifactActions,
      ...decompositionActions,
      ...caveSocialActions,
      ...tianjiaoActions,
      ...guildMembershipActions,
      ...friendActions,
      ...masterActions,
      ...marketActions,
      ...bountyActions,
      ...pvpActions,
      ...pkActions,
      ...pkBattleActions,
      ...treasureActions,
      ...fishingActions,
      ...companionActions,
      ...encyclopediaActions,
      ...baseDataActions,
      ...glossaryActions,
      ...feedbackActions,
      ...guildStorylineActions,
      ...secretRealmActions,
      ...newcomerActions,
      ...peiyuanActions,
      ...mingwuActions,
      ...achievementActions,
      ...tongtianActions,
      ...growthActions,
      ...teamActions,
      ...settingsActions,
      ...taskActions,
      ...taskHomeActions,
      ...taskInventoryActions,
      ...guildRoutineActions,
      ...soulActions,
      ...spiritRootActions,
      ...shopActions,
      ...itemActions,
      ...skillActions,
      ...rewardActions,
      ...commonQueryActions,
      ...commonActions,
      ...cultivationActions,
      ...templateActions,
      ...loadoutActions,
      ...battleActions,
      ...adventureActions,
      ...storylineActions,
      ...caveActions,
      ...guildActions,
      ...craftingActions,
      ...tribulationActions,
      ...rechargeCatalogActions,
      ...publicTribulationActions,
      ...bagQueryActions,
      ...bodyTrainingActions,
      ...encounterActions,
      ...dailyLifeActions,
      ...recycleActions,
      ...rivalryActions,
      ...spiritPetActions,
      ...shopRaidActions,
      ...rankingActions,
      ...scarecrowActions,
      ...supplementaryActions,
      ...groupBenefitActions,
      ...fishingCurrentActions,
      get_inventory: Expose.action<{ category: 'prop' | 'material'; page?: number; subtype?: string }, ReturnType<typeof projectInventory>>({
        description:
          '分页查询当前玩家道具(prop)或材料(material)背包；page 默认 1，subtype 可选。道具分组：bag-fishing、bag-formation、bag-skill-growth、bag-identity、bag-other；材料分组：bag-farm、bag-breakthrough、bag-soul-path、bag-soul-artifact、bag-forge。道具的 userItemId 可用于 consume_inventory_item 或背包实例锁定；库存数量不代表可直接消耗。',
        effect: 'read',
        inputSchema: {
          type: 'object',
          additionalProperties: false,
          required: ['category'],
          properties: {
            category: { type: 'string', enum: ['prop', 'material'] },
            page: { type: 'integer', minimum: 1, maximum: 2147483647 },
            subtype: { type: 'string', minLength: 1, maxLength: 100 }
          }
        },
        outputSchema: inventorySchema,
        authorize,
        handler: async (input, context) => {
          const { bid, uid, request } = await currentPlayer(context);
          const page = await getBackendInventory(bid, uid, { ...input, page: input.page ?? 1 }, request);

          context.signal.throwIfAborted();

          return projectInventory(page);
        }
      }),
      get_battle_templates: Expose.action<Record<string, never>, ReturnType<typeof projectTemplates>>({
        description: '查询当前配装与已保存战斗模板，包括缺失装备和功法数量；服务端保留境界资格校验，不保存或应用模板。',
        effect: 'read',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        outputSchema: templatesSchema,
        authorize,
        handler: async (_input, context) => {
          const { bid, uid } = await currentPlayer(context);

          const templates = await getBackendBattleTemplates(bid, uid, context.signal);

          context.signal.throwIfAborted();

          return projectTemplates(templates);
        }
      }),
      get_attributes: Expose.action<Record<string, never>, unknown>({
        description:
          '查询当前玩家的属性面板。暴击相关数值优先读取 criticalRates；resourceRecovery 返回回灵、回念及来源。可选字段缺失表示未返回，数值及单位沿用服务端；不结算资源，不执行游戏操作。',
        effect: 'read',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        outputSchema: attributesSchema,
        authorize,
        handler: async (_input, context) => {
          const { bid, uid } = await currentPlayer(context);
          const panel = await getBackendAttributePanel(bid, uid, context.signal);

          context.signal.throwIfAborted();

          return project(attributesSchema, panel);
        }
      })
    }
  });

// Bind explicit observation declarations to their exported names, never name heuristics.
bindExecutionPolicies(gameExpose.getConfigs());
