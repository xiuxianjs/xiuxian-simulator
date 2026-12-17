import { parseFatePanel, type FatePanel } from './fate';
export type PlayerTalent = {
  code: string;
  name: string;
  category: '修行' | '生活' | '战斗';
  description: string;
  enabled: boolean;
  implemented: boolean;
};
export type PlayerTalents = { fate?: FatePanel; granted: boolean; rulesVersion: number; talents: PlayerTalent[] };

export function parsePlayerTalents(value: unknown): PlayerTalents {
  if (
    !value ||
    typeof value !== 'object' ||
    !('granted' in value) ||
    typeof value.granted !== 'boolean' ||
    !('rulesVersion' in value) ||
    !Number.isSafeInteger(value.rulesVersion) ||
    !('talents' in value) ||
    !Array.isArray(value.talents)
  ) {
    throw new Error('天赋响应不完整');
  }
  const categories = new Set<string>();
  const talents: PlayerTalent[] = value.talents.map((row: unknown) => {
    if (
      !row ||
      typeof row !== 'object' ||
      !('code' in row) ||
      typeof row.code !== 'string' ||
      !('name' in row) ||
      typeof row.name !== 'string' ||
      !('category' in row) ||
      (row.category !== '修行' && row.category !== '生活' && row.category !== '战斗') ||
      !('description' in row) ||
      typeof row.description !== 'string' ||
      !('enabled' in row) ||
      typeof row.enabled !== 'boolean' ||
      !('implemented' in row) ||
      typeof row.implemented !== 'boolean' ||
      (row.enabled && !row.implemented) ||
      categories.has(row.category)
    ) {
      throw new Error('天赋条目不完整');
    }
    categories.add(row.category);

    return { code: row.code, name: row.name, category: row.category, description: row.description, enabled: row.enabled, implemented: row.implemented };
  });

  if (talents.length !== (value.granted ? 3 : 0)) {
    throw new Error('天赋数量不完整');
  }

  return { ...('fate' in value ? { fate: parseFatePanel(value.fate) } : {}), granted: value.granted, rulesVersion: value.rulesVersion as number, talents };
}
