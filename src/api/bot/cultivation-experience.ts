export type CultivationExperienceBreakdown = {
  baseExperience: number;
  bonusExperience: number;
  totalExperience: number;
};

export function parseCultivationExperience(value: unknown): CultivationExperienceBreakdown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('修为明细不完整');
  }
  const { baseExperience, bonusExperience, totalExperience } = value as CultivationExperienceBreakdown;

  if (
    !Number.isSafeInteger(baseExperience) ||
    !Number.isSafeInteger(bonusExperience) ||
    !Number.isSafeInteger(totalExperience) ||
    baseExperience < 0 ||
    bonusExperience < 0 ||
    baseExperience + bonusExperience !== totalExperience
  ) {
    throw new Error('修为明细不完整');
  }

  return { baseExperience, bonusExperience, totalExperience };
}
