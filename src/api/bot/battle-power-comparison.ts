export interface PowerPlayer {
  uid: number;
  name: string;
  realm: string;
  power: number;
}

export interface PowerRow {
  label: string;
  self: number;
  target: number;
  delta: number;
  unit?: '%';
  selfShare: number;
  targetShare: number;
}

export interface PowerDriver extends PowerRow {
  facts: PowerRow[];
}

export interface PowerSwap {
  label: string;
  powerDelta: number;
}

export interface PowerReport {
  status: 'ready';
  self: PowerPlayer;
  target: PowerPlayer;
  powerDelta: number;
  panel: PowerRow[];
  sources: PowerRow[];
  drivers: PowerDriver[];
  matchup: PowerRow[];
  swaps: PowerSwap[];
  training: PowerRow[];
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('战力对比响应无效');
  }

  return value as Record<string, unknown>;
}

function number(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('战力对比数值无效');
  }

  return value;
}

function text(value: unknown): string {
  if (typeof value !== 'string') {
    throw new Error('战力对比文字无效');
  }

  return value;
}

function player(value: unknown): PowerPlayer {
  const row = record(value);
  const uid = number(row.uid);

  if (!Number.isSafeInteger(uid) || uid <= 0) {
    throw new Error('战力对比角色编号无效');
  }

  return { uid, name: text(row.name), realm: text(row.realm), power: number(row.power) };
}

function list<T>(value: unknown, maximum: number, decode: (value: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > maximum) {
    throw new Error('战力对比明细无效');
  }

  return value.map(decode);
}

function row(value: unknown): PowerRow {
  const data = record(value);

  if (data.unit !== undefined && data.unit !== '%') {
    throw new Error('战力对比单位无效');
  }

  return {
    label: text(data.label),
    self: number(data.self),
    target: number(data.target),
    delta: number(data.delta),
    unit: data.unit,
    selfShare: number(data.selfShare ?? 0),
    targetShare: number(data.targetShare ?? 0)
  };
}

function driver(value: unknown): PowerDriver {
  const data = record(value);

  return { ...row(data), facts: list(data.facts ?? [], 3, row) };
}

function swap(value: unknown): PowerSwap {
  const data = record(value);

  return { label: text(data.label), powerDelta: number(data.powerDelta) };
}

export function parseBattlePowerComparison(value: unknown): PowerReport | { status: 'self' | 'hidden' | 'notFound' } {
  const data = record(value);

  if (data.status === 'self' || data.status === 'hidden' || data.status === 'notFound') {
    return { status: data.status };
  }
  if (data.status !== 'ready') {
    throw new Error('战力对比状态无效');
  }

  return {
    status: 'ready',
    self: player(data.self),
    target: player(data.target),
    powerDelta: number(data.powerDelta),
    panel: list(data.panel, 20, row),
    sources: list(data.sources, 20, row),
    drivers: list(data.drivers ?? [], 3, driver),
    matchup: list(data.matchup ?? [], 4, row),
    swaps: list(data.swaps ?? [], 2, swap),
    training: list(data.training, 20, row)
  };
}
