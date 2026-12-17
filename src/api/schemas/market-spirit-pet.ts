import { number, record, text } from './ranking-values';

export type MarketSpiritPet = {
  species: string;
  naturalTalent?: unknown;
  coTalent?: string;
  realmLevel: number;
  realmName?: string;
  cultivation: number;
  bloodline: number;
  bloodlineRefinement: number;
  ancestral: boolean;
  expiresAt: string;
};

export function readMarketSpiritPet(value: unknown): MarketSpiritPet {
  const row = record(value);
  const expiresAt = text(row.expiresAt);
  const bloodline = number(row.bloodline);

  if (!Number.isFinite(Date.parse(expiresAt)) || bloodline < 1 || bloodline > 5 || typeof row.ancestral !== 'boolean') {
    throw new Error('灵宠交易信息不完整');
  }

  return {
    coTalent: typeof row.coTalent === 'string' ? row.coTalent : undefined,
    species: text(row.species),
    naturalTalent: row.naturalTalent,
    realmLevel: number(row.realmLevel),
    realmName: row.realmName === undefined ? undefined : text(row.realmName),
    cultivation: number(row.cultivation),
    bloodline,
    bloodlineRefinement:
      typeof row.bloodlineRefinement === 'number' ? number(row.bloodlineRefinement) : typeof row.godRank === 'number' ? Math.min(4, number(row.godRank)) : 0,
    ancestral: row.ancestral,
    expiresAt
  };
}
