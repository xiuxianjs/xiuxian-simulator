import { number, record, text } from './ranking-values';

export type MarketSpiritPet = {
  species: string;
  realmLevel: number;
  realmName?: string;
  cultivation: number;
  bloodline: number;
  godRank: number;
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
    species: text(row.species), realmLevel: number(row.realmLevel),
    realmName: row.realmName === undefined ? undefined : text(row.realmName),
    cultivation: number(row.cultivation), bloodline, godRank: number(row.godRank), ancestral: row.ancestral, expiresAt
  };
}
