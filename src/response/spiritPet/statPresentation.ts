import { record } from '@src/api/schemas/ranking-values';

const stats = [
  ['life', '生命'],
  ['physicalAttack', '物攻'],
  ['magicAttack', '法攻'],
  ['physicalDefense', '物防'],
  ['magicDefense', '法防'],
  ['speed', '速度']
] as const;
const statLabels = new Map<string, string>(stats);

export const bloodlines = ['', '凡', '灵', '珍', '奇', '神'];

export function spiritPetBloodlineName(grade: number) {
  return bloodlines[grade] || '未知';
}

export function spiritPetBloodlineGrade(grade: number) {
  return `先天血脉：${spiritPetBloodlineName(grade)}`;
}

export function spiritPetBloodlineFacts(grade: number, level: number, cap = 0) {
  const progress = cap > 0 ? ` / +${cap}` : '';

  return [spiritPetBloodlineGrade(grade), `强化等级：+${level}${progress}`];
}

function asRow(input: unknown) {
  return input && typeof input === 'object' && !Array.isArray(input) ? record(input) : undefined;
}

export function naturalTalentLine(input: unknown, compact = false) {
  const talent = asRow(input);

  if (!talent) {
    return '';
  }
  const primary = statLabels.get(String(talent.primary));
  const secondary = statLabels.get(String(talent.secondary));

  if (
    !primary ||
    !secondary ||
    typeof talent.primaryPercent !== 'number' ||
    typeof talent.secondaryPercent !== 'number' ||
    typeof talent.generalPercent !== 'number'
  ) {
    return '';
  }

  if (compact) {
    return `天生天赋：${primary} +${talent.primaryPercent}% · ${secondary} +${talent.secondaryPercent}% · 其余 +${talent.generalPercent}%`;
  }

  return `天生偏向（按境界基础属性）：主偏：${primary} +${talent.primaryPercent}% · 副偏：${secondary} +${talent.secondaryPercent}% · 其余四项 +${talent.generalPercent}%`;
}

export function spiritPetStatLine(label: string, input: unknown, additive = true) {
  const row = asRow(input);

  if (!row) {
    return '';
  }
  const values = stats.flatMap(([key, name]) => {
    const value = row[key];

    return typeof value === 'number' && (!additive || value !== 0) ? [`${name} ${additive && value > 0 ? '+' : ''}${value}`] : [];
  });

  return `${label}：${values.length > 0 ? values.join(' · ') : '暂无加成'}`;
}

export function spiritPetStatBreakdown(input: unknown) {
  const breakdown = asRow(input);

  return breakdown
    ? [
        naturalTalentLine(breakdown.talent),
        spiritPetStatLine('境界基础', breakdown.realmBase, false),
        spiritPetStatLine('天生加成', breakdown.natural),
        spiritPetStatLine('先天血脉加成', breakdown.bloodline),
        spiritPetStatLine('血脉强化加成', breakdown.enhancement)
      ].filter(Boolean)
    : [];
}
