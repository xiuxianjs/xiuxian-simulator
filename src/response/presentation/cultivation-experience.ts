import type { CultivationExperienceBreakdown } from '@src/api/bot/cultivation-experience';

export function cultivationExperienceLines(experience: CultivationExperienceBreakdown, prefix = ''): string[] {
  return [
    `${prefix}基础修为：${experience.baseExperience}`,
    `${prefix}加成修为：${experience.bonusExperience}`,
    `${prefix}累计修为：${experience.totalExperience}`
  ];
}
