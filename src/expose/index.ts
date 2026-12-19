import { Expose } from 'alemonjs';
import { conversationLifecycle } from '../agent-play/lifecycle';
import { getBackendAttributePanel } from '../api/bot/attribute-panel';
import { getBackendBattleTemplates } from '../api/bot/battle-templates-query';
import { getBackendInventory } from '../api/bot/inventory';
import { authorize, currentPlayer } from './access';
import { achievementActions } from './achievement-actions';
import { activityActions } from './activity-actions';
import { adventureActions } from './adventure-actions';
import { bagQueryActions } from './bags';
import { baoluActions } from './baolu-actions';
import { baseDataActions } from './base-data-actions';
import { battleActions } from './battle-actions';
import { battleMemoryActions } from './battle-memory-actions';
import { bountyActions } from './bounty-actions';
import { caveActions } from './cave-actions';
import { caveSocialActions } from './cave-social-actions';
import { commonActions } from './common-actions';
import { commonQueryActions } from './common-queries';
import { companionActions } from './companion-actions';
import { craftingActions } from './crafting-actions';
import { cultivationActions } from './cultivation-actions';
import { decompositionActions } from './decomposition-actions';
import { encyclopediaActions } from './encyclopedia-actions';
import { bindExecutionPolicies } from './execution-policy';
import { explorationActions } from './exploration-actions';
import { feedbackActions } from './feedback-actions';
import { fishingActions } from './fishing-actions';
import { forgeOrderActions } from './forge-order-actions';
import { friendActions } from './friend-actions';
import { glossaryActions } from './glossary-actions';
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
import { rechargeCatalogActions } from './recharge-catalog-actions';
import { referralActions } from './referral-actions';
import { registrationActions } from './registration-actions';
import { returnRewardsActions } from './return-rewards-actions';
import { rewardActions } from './reward-actions';
import { scheduledHarvest } from './scheduled-harvest';
import { secretRealmActions } from './secret-realm-actions';
import { settingsActions } from './settings-actions';
import { shopActions } from './shop-actions';
import { skillActions } from './skill-actions';
import { soulActions } from './soul-actions';
import { soulArtifactActions } from './soul-artifact-actions';
import { spiritRootActions } from './spirit-root-actions';
import { storageLockActions } from './storage-lock-actions';
import { storylineActions } from './storyline-actions';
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

const numericFields = [
  'strength',
  'maxStrength',
  'intelligence',
  'maxIntelligence',
  'constitution',
  'maxConstitution',
  'agility',
  'maxAgility',
  'luck',
  'maxLuck',
  'combatPower',
  'physicalAttack',
  'physicalDefense',
  'magicAttack',
  'magicDefense',
  'spiritualPower',
  'mentalPower',
  'hp',
  'speed',
  'critRate',
  'critDamage',
  'antiCritRate',
  'hitRate',
  'dodgeRate'
] as const;

type Attributes = {
  uid: number;
  daoName: string;
  realmName: string;
  maxAttributeBonus: number;
  access: { canUseMeridian: boolean; canUseSoulArtifact: boolean; canUseSoulPath: boolean };
  critDamageImmunity?: number;
  mpRecoveryEfficiency?: number;
  mentalRecoveryEfficiency?: number;
} & Record<(typeof numericFields)[number], number>;

const capabilityCard = { displayName: '修仙模拟器', entryCommand: '/修仙帮助' };

export const gameExpose = Expose.create()
  .provide(conversationLifecycle)
  .provide(scheduledHarvest)
  .provide({
    ...capabilityCard,
    name: GAME_EXPOSE_PROTOCOL,
    version: '1.327.0',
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

          return projectTemplates(await getBackendBattleTemplates(bid, uid, context.signal));
        }
      }),
      get_attributes: Expose.action<Record<string, never>, Attributes>({
        description: '查询当前玩家的属性面板。数值及单位沿用服务端；不结算资源，不执行游戏操作。',
        effect: 'read',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        outputSchema: {
          type: 'object',
          properties: {
            uid: { type: 'integer', minimum: 1 },
            daoName: { type: 'string' },
            realmName: { type: 'string' },
            maxAttributeBonus: { type: 'integer' },
            access: {
              type: 'object',
              properties: { canUseMeridian: { type: 'boolean' }, canUseSoulArtifact: { type: 'boolean' }, canUseSoulPath: { type: 'boolean' } },
              required: ['canUseMeridian', 'canUseSoulArtifact', 'canUseSoulPath'],
              additionalProperties: false
            },
            critDamageImmunity: { type: 'number' },
            mpRecoveryEfficiency: { type: 'number' },
            mentalRecoveryEfficiency: { type: 'number' },
            ...Object.fromEntries(numericFields.map(key => [key, { type: 'integer' as const }]))
          },
          required: ['uid', 'daoName', 'realmName', 'maxAttributeBonus', 'access', ...numericFields],
          additionalProperties: false
        },
        authorize,
        handler: async (_input, context) => {
          const { bid, uid } = await currentPlayer(context);
          const panel = await getBackendAttributePanel(bid, uid, context.signal);

          return {
            uid: panel.uid,
            daoName: panel.daoName,
            realmName: panel.realmName,
            maxAttributeBonus: panel.maxAttributeBonus,
            access: panel.access,
            ...(panel.mpRecoveryEfficiency === undefined ? {} : { mpRecoveryEfficiency: panel.mpRecoveryEfficiency }),
            ...(panel.critDamageImmunity === undefined ? {} : { critDamageImmunity: panel.critDamageImmunity }),
            ...(panel.mentalRecoveryEfficiency === undefined ? {} : { mentalRecoveryEfficiency: panel.mentalRecoveryEfficiency }),
            ...Object.fromEntries(numericFields.map(key => [key, panel[key]]))
          } as Attributes;
        }
      })
    }
  });

// Bind explicit observation declarations to their exported names, never name heuristics.
bindExecutionPolicies(gameExpose.getConfigs());
