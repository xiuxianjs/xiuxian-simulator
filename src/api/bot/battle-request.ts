import type { OperationId } from '../registry';

export const UNKNOWN_BATTLE_RESULT = '战斗结果暂未确认，请先查看角色状态和战斗记录，避免重复操作。';

// These commands settle gameplay, so their request budget must cover row-lock
// waits and settlement. Queries and other writes retain the configured budget.
const battleOperations = new Set<OperationId>([
  'post_players_id_dungeons_sweep',
  'post_players_id_dungeons_sweep_free',
  'post_players_id_dungeons_challenge',
  'post_players_id_dungeons_dungeonId_challenge',
  'post_players_id_storyline_sweep',
  'post_players_id_storyline_stages_stageId_challenge',
  'post_players_id_storyline_manual_battles',
  'post_players_id_storyline_manual_battles_sessionId_choices',
  'post_players_id_tower_challenge',
  'post_players_id_tower_sweep',
  'post_players_id_world_boss_challenge',
  'post_players_id_world_boss_challenge_all',
  'post_players_id_tongtian_tower_challenges',
  'post_players_id_tongtian_tower_sweeps',
  'post_players_id_tongtian_tower_batch_challenges',
  'post_players_id_tianjiao_challenges',
  'post_spar_playerId_targetId',
  'post_robbery_playerId_targetId',
  'post_counter_attacks_playerId_robberyLogId',
  'post_players_id_scarecrow_challenge',
  'post_players_id_guild_storyline_challenge',
  'post_players_id_secret_realms_realmNo_positions_positionNo_challenge',
  'post_players_id_guild_competition_knockout_challenges',
  'post_bounties_bountyId_accept',
  'post_players_id_spar_command',
  'post_players_id_storyline_challenge_command',
  'post_players_id_realm_promotion_command',
  'post_players_id_realm_promotion'
]);
const batchOperations = new Set<OperationId>([
  'post_players_id_world_boss_challenge_all',
  'post_players_id_tongtian_tower_batch_challenges',
  'post_players_id_dungeons_sweep_free'
]);

export function isBattleOperation(operation: OperationId): boolean {
  return battleOperations.has(operation);
}
const fishingWriteOperations = new Set([
  'fishing.preview',
  'fishing.confirm',
  'fishing.start-current',
  'fishing.renew-current',
  'fishing.use-net-current',
  'fishing.stop-current',
  'fishing.configure',
  'fishing.purchase',
  'fishing.pack-checkout'
]);

// Cave batch actions settle several plots in one request and compose their own
// per-step transactions, so one command costs about as much as four single-plot
// commands. Give them the same budget as a settling battle; the idempotency key
// is unchanged, so a longer wait never authorizes a retry.
const caveSettlementOperations = new Set(['checkin.routine', 'cave.tend-all', 'cave.companion-tend-all', 'cave.harvest']);

export function backendRequestTimeout(operation: OperationId, configured: number, parameters?: unknown): number {
  // Fishing writes can advance an existing session, reserve supplies and commit
  // an original receipt. Keep their budget separate from battle error wording;
  // a longer wait never authorizes a retry or changes the idempotency key.
  if (operation === 'post_robot_business_operation' || operation === 'post_v2_robot_business_operation') {
    const path = parameters && typeof parameters === 'object' && 'path' in parameters ? parameters.path : undefined;
    const business = path && typeof path === 'object' && 'operation' in path ? path.operation : undefined;

    // The confirmation re-executes the original sweep or challenge, which can
    // use a batch-sized settlement budget. Keep that budget even though the
    // request path is now experience.overflow-confirm.
    if (business === 'experience.overflow-confirm') {
      return Math.max(configured, 120_000);
    }
    if (typeof business === 'string' && fishingWriteOperations.has(business)) {
      return Math.max(configured, 60_000);
    }
    if (typeof business === 'string' && caveSettlementOperations.has(business)) {
      return Math.max(configured, 60_000);
    }
  }

  return Math.max(configured, batchOperations.has(operation) ? 120_000 : battleOperations.has(operation) ? 60_000 : configured);
}

const combinedBattleOperations: Record<string, OperationId> = {
  'realm.promotion': 'post_players_id_realm_promotion_command',
  'storyline.sweep': 'post_players_id_storyline_sweep',
  'storyline.choice': 'post_players_id_storyline_manual_battles_sessionId_choices',
  'storyline.challenge': 'post_players_id_storyline_challenge_command',
  'pvp.robbery': 'post_robbery_playerId_targetId',
  'pvp.counter-attack': 'post_counter_attacks_playerId_robberyLogId',
  'pvp.spar': 'post_players_id_spar_command',
  'scarecrow.challenge': 'post_players_id_scarecrow_challenge',
  'bounty.accept': 'post_bounties_bountyId_accept',
  'secret-realm.challenge': 'post_players_id_secret_realms_realmNo_positions_positionNo_challenge',
  'dungeon.sweep-free': 'post_players_id_dungeons_sweep_free',
  'demon-tower.sweep': 'post_players_id_tower_sweep',
  'ranking.challenge': 'post_players_id_tongtian_tower_challenges',
  'ranking.batch-challenge': 'post_players_id_tongtian_tower_batch_challenges',
  'ranking.sweep': 'post_players_id_tongtian_tower_sweeps',
  'tianjiao.challenge': 'post_players_id_tianjiao_challenges',
  'guild.storyline-challenge': 'post_players_id_guild_storyline_challenge',
  'competition.challenge': 'post_players_id_guild_competition_knockout_challenges'
};

/** Preserve original battle budgets and uncertain-result feedback behind the combined route. */
export function backendTransportOperation(operation: OperationId, parameters: unknown): OperationId {
  if (operation !== 'post_robot_business_operation' && operation !== 'post_v2_robot_business_operation') {
    return operation;
  }
  const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const request = record(parameters),
    path = record(request.path),
    body = record(request.body);

  if (path.operation === 'dungeon.challenge') {
    return record(body.arguments).mode === 'challenge' ? 'post_players_id_dungeons_challenge' : operation;
  }

  if (path.operation === 'dungeon.sweep') {
    return record(body.arguments).mode === 'sweep' ? 'post_players_id_dungeons_sweep' : operation;
  }

  if (path.operation === 'demon-tower.challenge') {
    const stars = record(body.arguments).stars;

    return typeof stars === 'number' && Number.isInteger(stars) && stars >= 1 && stars <= 3 ? 'post_players_id_tower_challenge' : operation;
  }

  if (path.operation === 'world-boss.challenge') {
    if (record(body.arguments).mode === 'usage') {
      return operation;
    }

    return record(body.arguments).mode === 'all' ? 'post_players_id_world_boss_challenge_all' : 'post_players_id_world_boss_challenge';
  }

  return typeof path.operation === 'string' && Object.hasOwn(combinedBattleOperations, path.operation) ? combinedBattleOperations[path.operation] : operation;
}
