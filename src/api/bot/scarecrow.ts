import { exactInteger } from '../core/exact-json';
import { requestBackend, writeContext } from './client';
import type { BackendRequestContext } from './context';

export type BackendScarecrowSkillStat = { skillName: string; count: number; totalDamage: number | bigint; damageShareText: string; totalDamageText?: string };
export type BackendScarecrowSummary = {
  totalDamageText?: string;
  skillDamageText?: string;
  buffDamageText?: string;
  maxSingleDamageText?: string;
  totalDamage: number | bigint;
  skillDamage: number | bigint;
  buffDamage: number | bigint;
  skills: BackendScarecrowSkillStat[];
  totalSkillAttacks: number;
  critCount: number;
  critRate: number;
  critRateText: string;
  buffDamageShareText: string;
  maxSingleDamage: number | bigint;
  maxSingleDamageSkill: string;
  maxSingleDamageRound: number;
};
export type BackendScarecrowTarget = { realmName: string; hp: number | bigint; physicalDefense: number | bigint; magicDefense: number | bigint };
export type BackendScarecrowResult = {
  target?: BackendScarecrowTarget;
  summary: BackendScarecrowSummary;
  logId: string;
  rounds: number;
  overrides?: ScarecrowOverride[];
};

function row(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('稻草人测试响应不完整');
  }

  return value as Record<string, unknown>;
}
function integerField(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error('稻草人测试响应不完整');
  }

  return value;
}
// Exact decimal companions preserve damage beyond JavaScript's safe integer range.
function damageField(value: unknown, exact: unknown): number | bigint {
  if (exact !== undefined) {
    if (typeof exact !== 'string' || !/^(0|[1-9]\d*)$/.test(exact)) {
      throw new Error('稻草人测试响应不完整');
    }
    const parsed = BigInt(exact);

    return parsed <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(parsed) : parsed;
  }

  return exactInteger(value);
}
function numberField(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('稻草人测试响应不完整');
  }

  return value;
}

export async function challengeBackendScarecrow(
  bid: string,
  uid: number,
  roundsText: string | undefined,
  request?: BackendRequestContext
): Promise<BackendScarecrowResult> {
  if (!bid.trim() || !Number.isSafeInteger(uid) || uid < 1 || (roundsText !== undefined && !/^\d+$/.test(roundsText))) {
    throw new Error('稻草人测试参数无效');
  }

  return parseBackendScarecrow(
    await requestBackend(bid, 'post_players_id_scarecrow_challenge', {
      path: { id: uid },
      body: { ...(roundsText === undefined ? {} : { roundsText }) },
      ...writeContext(request)
    })
  );
}

export function parseBackendScarecrow(value: unknown): BackendScarecrowResult {
  const data = row(value);
  const summary = row(data.summary);

  if (
    typeof data.logId !== 'string' ||
    !Array.isArray(summary.skills) ||
    typeof summary.critRateText !== 'string' ||
    typeof summary.buffDamageShareText !== 'string' ||
    typeof summary.maxSingleDamageSkill !== 'string'
  ) {
    throw new Error('稻草人测试响应不完整');
  }
  const skills = summary.skills.map(value => {
    const skill = row(value);

    if (typeof skill.skillName !== 'string' || typeof skill.damageShareText !== 'string') {
      throw new Error('稻草人测试响应不完整');
    }

    return {
      skillName: skill.skillName,
      count: integerField(skill.count),
      totalDamage: damageField(skill.totalDamage, skill.totalDamageText),
      ...(typeof skill.totalDamageText === 'string' ? { totalDamageText: skill.totalDamageText } : {}),
      damageShareText: skill.damageShareText
    };
  });

  const target = data.target === undefined ? undefined : parseScarecrowTarget(data.target);

  return {
    ...(target ? { target } : {}),
    ...(data.overrides === undefined ? {} : { overrides: parseScarecrowOverrides(data.overrides) }),
    logId: data.logId,
    rounds: integerField(data.rounds),
    summary: {
      totalDamage: damageField(summary.totalDamage, summary.totalDamageText),
      ...(typeof summary.totalDamageText === 'string' ? { totalDamageText: summary.totalDamageText } : {}),
      skillDamage: damageField(summary.skillDamage, summary.skillDamageText),
      ...(typeof summary.skillDamageText === 'string' ? { skillDamageText: summary.skillDamageText } : {}),
      buffDamage: damageField(summary.buffDamage, summary.buffDamageText),
      ...(typeof summary.buffDamageText === 'string' ? { buffDamageText: summary.buffDamageText } : {}),
      skills,
      totalSkillAttacks: integerField(summary.totalSkillAttacks),
      critCount: integerField(summary.critCount),
      critRate: numberField(summary.critRate),
      critRateText: summary.critRateText,
      buffDamageShareText: summary.buffDamageShareText,
      maxSingleDamage: damageField(summary.maxSingleDamage, summary.maxSingleDamageText),
      ...(typeof summary.maxSingleDamageText === 'string' ? { maxSingleDamageText: summary.maxSingleDamageText } : {}),
      maxSingleDamageSkill: summary.maxSingleDamageSkill,
      maxSingleDamageRound: integerField(summary.maxSingleDamageRound)
    }
  };
}

export type ScarecrowKind = 'equipment' | 'skill' | 'artifact';
type ScarecrowOption = { id: number; name: string };
export type ScarecrowOverride = { kind: ScarecrowKind; slot: number; templateId: number; name: string; value?: number };

function parseScarecrowTarget(input: unknown): BackendScarecrowTarget {
  const target = row(input);

  if (typeof target.realmName !== 'string') {
    throw new Error('稻草人测试响应不完整');
  }

  return {
    realmName: target.realmName,
    hp: exactInteger(target.hp),
    physicalDefense: exactInteger(target.physicalDefense),
    magicDefense: exactInteger(target.magicDefense)
  };
}

function nameField(value: unknown): string {
  if (typeof value !== 'string' || !value) {
    throw new Error('稻草人配装响应不完整');
  }

  return value;
}

export function isScarecrowKind(value: unknown): value is ScarecrowKind {
  return value === 'equipment' || value === 'skill' || value === 'artifact';
}

function parseScarecrowOverrides(input: unknown): ScarecrowOverride[] {
  if (!Array.isArray(input)) {
    throw new Error('稻草人配装响应不完整');
  }

  return input.map(item => {
    const value = row(item);

    if (!isScarecrowKind(value.kind)) {
      throw new Error('稻草人配装响应不完整');
    }

    return {
      kind: value.kind,
      slot: integerField(value.slot),
      templateId: integerField(value.templateId),
      name: nameField(value.name),
      ...(value.value === undefined ? {} : { value: integerField(value.value) })
    };
  });
}

export function parseScarecrowLoadout(input: unknown) {
  const data = row(input);
  const options = (input: unknown): ScarecrowOption[] => {
    if (input === undefined) {
      return [];
    }
    if (!Array.isArray(input)) {
      throw new Error('稻草人配装响应不完整');
    }

    return input.map(item => {
      const option = row(item);
      const id = integerField(option.id);

      if (id < 1) {
        throw new Error('稻草人配装响应不完整');
      }

      return { id, name: nameField(option.name) };
    });
  };

  return {
    target: parseScarecrowTarget(data.target),
    overrides: parseScarecrowOverrides(data.overrides),
    slots: options(data.slots),
    choices: options(data.choices),
    page: data.page === undefined ? 1 : integerField(data.page),
    total: data.total === undefined ? 1 : integerField(data.total),
    maxValue: data.maxValue === undefined ? undefined : integerField(data.maxValue)
  };
}
