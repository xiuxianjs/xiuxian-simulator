export type SpiritPetPresence = {
  name: string;
  species: string;
  bloodline: number;
  realm: string;
  status?: string;
  remainingSeconds?: number;
};

export type SpiritPetWelcomeProfile = {
  name: string;
  realm: string;
  pet: SpiritPetPresence;
  bannerImageUrl?: string;
};

export function parseSpiritPetPresence(value: unknown): SpiritPetPresence | undefined {
  if (typeof value !== 'object' || value === null) { return; }
  const { name, species, bloodline, realm, status, remainingSeconds } = value as Partial<SpiritPetPresence>;

  if (typeof name !== 'string' || !name || typeof species !== 'string' || typeof realm !== 'string' ||
      typeof bloodline !== 'number' || !Number.isInteger(bloodline) || bloodline < 1 || bloodline > 5) { return; }

  return {
    name, species, bloodline, realm,
    ...(typeof status === 'string' ? { status } : {}),
    ...(typeof remainingSeconds === 'number' && Number.isSafeInteger(remainingSeconds) && remainingSeconds >= 0 ? { remainingSeconds } : {})
  };
}
