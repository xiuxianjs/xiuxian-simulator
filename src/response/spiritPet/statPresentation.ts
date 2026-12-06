import { record } from '@src/api/schemas/ranking-values';

const stats = [
  ['life', '生命'], ['physicalAttack', '物攻'], ['magicAttack', '法攻'],
  ['physicalDefense', '物防'], ['magicDefense', '法防'], ['speed', '速度']
] as const;
const statLabels = new Map<string, string>(stats);

function asRow(input: unknown) {
  return input && typeof input === 'object' && !Array.isArray(input) ? record(input) : undefined;
}

export function naturalTalentLine(input: unknown) {
  const talent = asRow(input);
  if (!talent) {
    return '';
  }
  const primary = statLabels.get(String(talent.primary));
  const secondary = statLabels.get(String(talent.secondary));
  if (!primary || !secondary ||
      typeof talent.primaryPercent !== 'number' || typeof talent.secondaryPercent !== 'number' || typeof talent.generalPercent !== 'number') {
    return '';
  }

  return `主偏：${primary} +${talent.primaryPercent}% · 副偏：${secondary} +${talent.secondaryPercent}% · 其余 +${talent.generalPercent}%`;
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
  return breakdown ? [
    naturalTalentLine(breakdown.talent),
    spiritPetStatLine('境界基础', breakdown.realmBase, false),
    spiritPetStatLine('天生加成', breakdown.natural),
    spiritPetStatLine('血脉加成', breakdown.bloodline),
    spiritPetStatLine('强化加成', breakdown.enhancement)
  ].filter(Boolean) : [];
}
