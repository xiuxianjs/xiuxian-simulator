import { repeatPresentationHeaders } from './repeat-presentation';
import { requestBackend, writeContext } from './client';
import type { BackendRequestContext } from './context';

function record(value: unknown, message: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(message);
  }

  return value as Record<string, unknown>;
}
function integer(value: unknown, message: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(message);
  }

  return value;
}
export type GuildStorylineHome = {
  guildId: number;
  progress: Record<string, unknown>;
  stage: Record<string, unknown>;
  personalAttemptsUsed: number;
  claimableStages: number[];
  home: GuildStorylineHomeView;
};
type GuildStorylineContinuousView = {
  dailyStartStage: number;
  dailyEndStage: number;
  dailyStagesCleared: number;
  stagesCleared: number;
  stageCount: number;
  dailyAdvanceComplete: boolean;
  replayStage?: number;
  replayBossHp?: { remaining: number; max: number };
  participationDone: boolean;
  milestones: { slot: number; stage: number; spiritCrystal: number; state: string }[];
  stageRewards?: { stage: number; spiritCrystal: number; state: string }[];
};
export type GuildStorylineHomeView = {
  continuousView?: GuildStorylineContinuousView;
  participationRewardContribution?: number;
  allCleared: boolean;
  guildName: string;
  guildLevel: number;
  stageIndex: number;
  stageName: string;
  isElite: boolean;
  bossRemainingHp: number;
  bossMaxHp: number;
  totalDamage: number;
  retryBuffUsesLeft: number;
  retryBuffDamageRate: number;
  retryBuffText: string;
  personalAttemptsUsed: number;
  personalAttemptsLimit: number;
  personalDamage: number;
  personalParticipation: number;
  personalEffectiveChallenges: number;
  claimableStagesText: string;
  hasClaimableStages: boolean;
  canChallenge: boolean;
};
export function parseGuildStorylineHomeView(value: unknown): GuildStorylineHomeView {
  const row = record(value, '宗门主线首页投影不完整');
  const numeric = (key: string) => {
    const value = row[key];

    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`宗门主线首页缺少${key}`);
    }

    return value;
  };
  const string = (key: string) => {
    if (typeof row[key] !== 'string') {
      throw new Error(`宗门主线首页缺少${key}`);
    }

    return row[key];
  };
  const boolean = (key: string) => {
    if (typeof row[key] !== 'boolean') {
      throw new Error(`宗门主线首页缺少${key}`);
    }

    return row[key];
  };

  let continuousView: GuildStorylineContinuousView | undefined;

  if (row.continuous === true) {
    if (!Array.isArray(row.milestones)) {
      throw new Error('宗门主线首页缺少阶段奖励');
    }
    const stageCount = integer(row.stageCount, '宗门主线总关数无效');
    const replayHP = row.replayBossHp === undefined ? undefined : record(row.replayBossHp, '宗门主线重打血量无效');

    continuousView = {
      dailyStartStage: numeric('dailyStartStage'),
      dailyEndStage: numeric('dailyEndStage'),
      dailyStagesCleared: numeric('dailyStagesCleared'),
      stagesCleared: numeric('stagesCleared'),
      stageCount,
      dailyAdvanceComplete: row.dailyAdvanceComplete === true,
      replayStage: row.replayStage === undefined ? undefined : numeric('replayStage'),
      replayBossHp: replayHP && {
        remaining: integer(replayHP.remaining, '宗门主线重打剩余血量无效'),
        max: integer(replayHP.max, '宗门主线重打最大血量无效')
      },
      participationDone: row.participationDone === true,
      stageRewards: Array.isArray(row.stageRewards)
        ? row.stageRewards.map(value => {
            const item = record(value, '关卡奖励响应不完整');
            const stage = integer(item.stage, '关卡奖励关号无效');
            const spiritCrystal = integer(item.spiritCrystal, '关卡奖励金额无效');

            if (stage < 1 || stage > stageCount || spiritCrystal < 0 || !['claimable', 'claimed', 'locked'].includes(item.state as string)) {
              throw new Error('关卡奖励响应不完整');
            }

            return { stage, spiritCrystal, state: item.state as string };
          })
        : undefined,
      milestones: row.milestones.map(value => {
        const item = record(value, '阶段奖励响应不完整');
        const slot = integer(item.slot, '阶段奖励序号无效');

        if (slot < 1 || slot > 4 || !['claimable', 'claimed', 'locked'].includes(item.state as string)) {
          throw new Error('阶段奖励响应不完整');
        }

        return {
          slot,
          stage: integer(item.stage, '阶段奖励关号无效'),
          spiritCrystal: integer(item.spiritCrystal, '阶段奖励金额无效'),
          state: item.state as string
        };
      })
    };
  }

  return {
    ...(continuousView && { continuousView }),
    ...(row.participationRewardContribution === undefined ? {} : { participationRewardContribution: numeric('participationRewardContribution') }),
    allCleared: boolean('allCleared'),
    guildName: string('guildName'),
    guildLevel: numeric('guildLevel'),
    stageIndex: numeric('stageIndex'),
    stageName: string('stageName'),
    isElite: boolean('isElite'),
    bossRemainingHp: numeric('bossRemainingHp'),
    bossMaxHp: numeric('bossMaxHp'),
    totalDamage: numeric('totalDamage'),
    retryBuffUsesLeft: numeric('retryBuffUsesLeft'),
    retryBuffDamageRate: numeric('retryBuffDamageRate'),
    retryBuffText: string('retryBuffText'),
    personalAttemptsUsed: numeric('personalAttemptsUsed'),
    personalAttemptsLimit: numeric('personalAttemptsLimit'),
    personalDamage: numeric('personalDamage'),
    personalParticipation: numeric('personalParticipation'),
    personalEffectiveChallenges: numeric('personalEffectiveChallenges'),
    claimableStagesText: string('claimableStagesText'),
    hasClaimableStages: boolean('hasClaimableStages'),
    canChallenge: boolean('canChallenge')
  };
}
export async function getBackendGuildStorylineHome(bid: string | undefined, uid: number): Promise<GuildStorylineHome> {
  if (!bid) {
    throw new Error('查询缺少平台身份');
  }

  return parseGuildStorylineHome(await requestBackend(bid, 'get_players_id_guild_storyline', { path: { id: uid } }));
}

// The QQ overview and reward detail share ordered [stage, state, crystals] rows.
// Older servers still return the full stage and progress for this request.
export function parseGuildStorylineBubble(value: unknown): GuildStorylineHomeView {
  const data = record(value, '宗门主线资料不完整');

  if (data.guildId !== undefined) {
    return parseGuildStorylineHome(value).home;
  }
  const home = record(data.home, '宗门主线首页投影不完整');

  if (home.continuous !== true) {
    return parseGuildStorylineHomeView(home);
  }
  if (!Array.isArray(data.rewardRows) || !data.rewardRows.length || data.rewardRows.length !== home.stageCount) {
    throw new Error('关卡奖励响应不完整');
  }
  const stageRewards = data.rewardRows.map((row, index) => {
    if (!Array.isArray(row) || row.length !== 3 || row[0] !== index + 1) {
      throw new Error('关卡奖励响应不完整');
    }

    return { stage: row[0], state: row[1], spiritCrystal: row[2] };
  });

  return parseGuildStorylineHomeView({ ...home, stageRewards, milestones: [] });
}

type StorylineRewards = { stages: number[]; spiritCrystal: number };
type StorylinePanel =
  | { kind: 'home'; home: GuildStorylineHomeView; rewards?: StorylineRewards }
  | { kind: 'rewards'; guildName: string; guildLevel: number; rewards: StorylineRewards & { claimed: number[]; locked: number[] } };

export function parseGuildStorylinePanel(value: unknown, detail: boolean): StorylinePanel {
  const data = record(value, '宗门主线资料不完整');

  if (data.rewards === undefined) {
    const home = parseGuildStorylineBubble(value);
    const rows = home.continuousView?.stageRewards;

    if (!rows) {
      return { kind: 'home', home };
    }
    const claims = rows.filter(item => item.state === 'claimable');
    const rewards = {
      stages: claims.map(item => item.stage),
      spiritCrystal: claims.reduce((sum, item) => sum + item.spiritCrystal, 0)
    };

    if (!detail) {
      return { kind: 'home', home, rewards };
    }
    const claimed = rows.filter(item => item.state === 'claimed').map(item => item.stage);
    const locked = rows.filter(item => item.state === 'locked').map(item => item.stage);

    return { kind: 'rewards', guildName: home.guildName, guildLevel: home.guildLevel, rewards: { ...rewards, claimed, locked } };
  }

  const message = '关卡奖励响应不完整';
  const raw = record(data.rewards, message);
  const source = detail ? data : record(data.home, message);
  const count = integer(source.stageCount, message);
  const seen = new Set<number>();
  const stagesFor = (list: unknown) => {
    if (!Array.isArray(list)) {
      throw new Error(message);
    }

    return list.map((value, index) => {
      const stage = integer(value, message);

      if (stage < 1 || stage > count || seen.has(stage) || (index && stage <= list[index - 1])) {
        throw new Error(message);
      }
      seen.add(stage);

      return stage;
    });
  };
  const stages = stagesFor(raw.stages);
  const spiritCrystal = integer(raw.spiritCrystal, message);

  if (count < 1 || spiritCrystal < 0 || (!stages.length && spiritCrystal !== 0)) {
    throw new Error(message);
  }
  if (detail) {
    const claimed = stagesFor(raw.claimed);
    const locked = stagesFor(raw.locked);

    if (seen.size !== count || typeof source.guildName !== 'string') {
      throw new Error(message);
    }

    return {
      kind: 'rewards',
      guildName: source.guildName,
      guildLevel: integer(source.guildLevel, message),
      rewards: { stages, spiritCrystal, claimed, locked }
    };
  }
  if (source.continuous !== true) {
    throw new Error(message);
  }

  return { kind: 'home', home: parseGuildStorylineHomeView({ ...source, milestones: [] }), rewards: { stages, spiritCrystal } };
}

export function parseGuildStorylineHome(value: unknown): GuildStorylineHome {
  const data = record(value, '宗门主线资料不完整');

  return {
    guildId: integer(data.guildId, '宗门主线资料缺少宗门'),
    progress: record(data.progress, '宗门主线资料缺少进度'),
    stage: record(data.stage, '宗门主线资料缺少关卡'),
    personalAttemptsUsed: integer(data.personalAttemptsUsed, '宗门主线资料缺少次数'),
    home: parseGuildStorylineHomeView(data.home),
    claimableStages: Array.isArray(data.claimableStages)
      ? data.claimableStages.map(value => integer(value, '宗门主线可领奖关卡无效'))
      : (() => {
          throw new Error('宗门主线资料缺少可领奖关卡');
        })()
  };
}
export type GuildStorylineChallenge = Record<string, unknown> & {
  stageIndex: number;
  reward: Record<string, unknown> & {
    damageDealt: number;
    bossHpBefore: number;
    bossHpAfter: number;
    stageCleared: boolean;
    eliteDrop?: { rewardName: string; quantity: number } | null;
  };
};
export async function challengeBackendGuildStoryline(
  bid: string | undefined,
  uid: number,
  request: BackendRequestContext,
  repeatCommand?: string
): Promise<GuildStorylineChallenge> {
  if (!bid) {
    throw new Error('操作缺少平台身份');
  }

  return parseGuildStorylineChallenge(
    await requestBackend(bid, 'post_players_id_guild_storyline_challenge', {
      path: { id: uid },
      ...writeContext(request),
      headers: repeatPresentationHeaders(repeatCommand)
    })
  );
}

export function parseGuildStorylineChallenge(value: unknown): GuildStorylineChallenge {
  const data = record(value, '宗门主线挑战结算不完整');
  const stageIndex = integer(data.stageIndex, '宗门主线挑战关卡不完整');

  if (stageIndex <= 0) {
    throw new Error('宗门主线挑战关卡不完整');
  }
  const reward = record(data.reward, '宗门主线挑战结算不完整');
  const amount = (key: string) => {
    const value = integer(reward[key], `宗门主线挑战${key}不完整`);

    if (value < 0) {
      throw new Error(`宗门主线挑战${key}不完整`);
    }

    return value;
  };

  if (typeof reward.stageCleared !== 'boolean') {
    throw new Error('宗门主线挑战通关状态不完整');
  }

  let eliteDrop: { rewardName: string; quantity: number } | null | undefined;

  if (reward.eliteDrop !== null && reward.eliteDrop !== undefined) {
    const drop = record(reward.eliteDrop, '宗门主线精英掉落不完整');

    if (typeof drop.rewardName !== 'string' || !drop.rewardName.trim() || integer(drop.quantity, '宗门主线精英掉落数量无效') <= 0) {
      throw new Error('宗门主线精英掉落不完整');
    }
    eliteDrop = { ...drop, rewardName: drop.rewardName, quantity: drop.quantity as number };
  }
  for (const key of [
    'guildContributionAdded',
    'guildContributionCurrent',
    'guildDailyActivityAdded',
    'guildDailyActivityCurrent',
    'personalAttemptsUsed',
    'personalAttemptsLimit'
  ]) {
    if (reward[key] !== undefined) {
      amount(key);
    }
  }

  return {
    ...data,
    stageIndex,
    reward: {
      ...reward,
      eliteDrop,
      damageDealt: amount('damageDealt'),
      bossHpBefore: amount('bossHpBefore'),
      bossHpAfter: amount('bossHpAfter'),
      stageCleared: reward.stageCleared
    }
  };
}
