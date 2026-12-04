import type { BubbleSection } from '@src/response/presentation';

export type TrainingAction = {
  action: 'convert' | 'start' | 'breakthrough' | 'reserve';
  stageId?: number;
  multiplier?: number;
  items?: { itemId: number; quantity: number }[];
};

export type TrainingStats = { hp: string; physicalDefense: string; magicDefense: string; antiCritRate: string };
type TrainingLine = { itemId: number; name: string; quantity: number; unitPower: string };
export type TrainingReceipt = {
  majorPromotion?: boolean;
  promotionFailed?: boolean;
  progressLost?: string;
  nextPromotionSuccessRate?: number;
  action: string;
  message: string;
  stageId: number;
  targetStageId?: number;
  sessionId?: number;
  before: string;
  progressUnit?: string;
  curveVersion?: string;
  baseProgress?: string;
  after: string;
  cost: string;
  gain: string;
  applied: string;
  overflow: string;
  refund: string;
  statsBefore: TrainingStats;
  statsAfter: TrainingStats;
  items?: TrainingLine[];
  settlement?: TrainingReceipt;
};
export type TrainingQuote = {
  quoteToken: string;
  confirmationRef?: string;
  message: string;
  before: string;
  after: string;
  cost: string;
  gain: string;
  applied: string;
  overflow: string;
  stageId: number;
  targetStageId?: number;
  fromStageLabel?: string;
  toStageLabel?: string;
  promotionSuccessRate?: number;
  items?: TrainingLine[];
};
export type TrainingView = {
  unlocked: boolean;
  hint: string;
  stageId: number;
  realmName: string;
  stageName: string;
  stageDetailName?: string;
  stageAction: string;
  revision: number;
  power: string;
  progress: string;
  limit: number;
  capacity: number;
  overflow: string;
  attributes: TrainingStats;
  full: boolean;
  terminal: boolean;
  canBreak: boolean;
  actionsPaused?: boolean;
  nextStartAt?: string;
  nextRealmName?: string;
  nextStageName?: string;
  requiredCultivation?: string;
  realmReached?: boolean;
  promotionSuccessRate?: number;
  advanceRef?: string;
  startRefs?: Record<number, string>;
  overflowSessionId?: number;
  tiers: { multiplier: number; cost: string; base: string; allowed: boolean }[];
  materials: { itemId: number; name: string; required: number; available: number }[];
  ingredients: { itemId: number; name: string; available: number; power: string; reserved: number; held?: number }[];
  lastReceipt?: TrainingReceipt;
  lastSettlement?: TrainingReceipt;
};

function amountParts(value: string | number) {
  const match = /^(\d+)(?:\.(\d+)|\/(\d+))?$/.exec(String(value));

  if (!match) {
    return undefined;
  }
  const fractional = match[2] ?? '';
  const numerator = BigInt(match[1] + fractional);
  const denominator = fractional ? 10n ** BigInt(fractional.length) : BigInt(match[3] || '1');

  return denominator > 0n ? { numerator, denominator } : undefined;
}

function roundAmount(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator / 2n) / denominator;
}

export function displayAmount(value: string | number): string {
  const parts = amountParts(value);

  return parts ? roundAmount(parts.numerator, parts.denominator).toLocaleString('zh-CN') : '—';
}

export function displayProgress(progress: string, overflow: string | undefined, limit: number): string {
  const current = amountParts(progress);
  const carried = amountParts(overflow ?? '0');
  const max = displayAmount(limit);

  if (!current || !carried) {
    return `${displayAmount(progress)}/${max}`;
  }
  const numerator = current.numerator * carried.denominator + carried.numerator * current.denominator;
  const denominator = current.denominator * carried.denominator;

  return `${roundAmount(numerator, denominator).toLocaleString('zh-CN')}/${max}`;
}

export function displayStat(key: keyof TrainingStats, value: string): string {
  const parts = amountParts(value);

  if (!parts) {
    return '—';
  }
  if (key === 'antiCritRate') {
    const points = parts.numerator * 100n;

    if (points > 0n && points < parts.denominator) {
      return '<0.01%';
    }
    const hundredths = roundAmount(points, parts.denominator);
    const whole = (hundredths / 100n).toLocaleString('zh-CN');
    const fractional = (hundredths % 100n).toString().padStart(2, '0').replace(/0+$/, '');

    return fractional ? `${whole}.${fractional}%` : `${whole}%`;
  }

  return (parts.numerator / parts.denominator).toLocaleString('zh-CN');
}

export type TrainingHistory = { entries: { id: number; at: string; receipt: TrainingReceipt }[]; nextBefore?: number };
const actionNames: Record<string, string> = {
  convert: '转化药力',
  start: '开始淬炼',
  settle: '收功',
  breakthrough: '突破',
  reserve: '预留原料'
};

export function historySummary(r: TrainingReceipt): string {
  const name = actionNames[r.action] ?? '行功记录';
  const unit = r.progressUnit === 'standard-power' ? '进度' : '旧版进度';

  if (r.action === 'start') {
    if (r.settlement?.action === 'settle') {
      return `淬炼 · 扣 ${displayAmount(r.cost)} 药力 · 得 ${displayAmount(r.settlement.gain)} 进度`;
    }

    return `${name} · 扣 ${displayAmount(r.cost)} 药力`;
  }
  if (r.action === 'settle') {
    return `${name} · 得 ${displayAmount(r.gain)} ${unit}`;
  }
  if (r.action === 'convert') {
    return `${name} · 得 ${displayAmount(r.gain)} 药力`;
  }
  if (r.promotionFailed) {
    return `晋级失败 · 损失 ${displayAmount(r.progressLost ?? '0')} 进度`;
  }
  if (r.action === 'breakthrough' && r.majorPromotion) {
    return '晋级';
  }

  return name;
}

export function receiptLines(r: TrainingReceipt, standaloneAdvance = false): BubbleSection['lines'] {
  if (r.action === 'convert') {
    return [
      ...(r.items ?? []).map(item => `已消耗 ${item.name} ×${item.quantity}`),
      `获得药力：${displayAmount(r.gain)}`,
      `药力 ${displayAmount(r.before)} → ${displayAmount(r.after)}`
    ];
  }
  if (r.action === 'start' && r.settlement?.action === 'settle') {
    return [`消耗药力 ${displayAmount(r.cost)}`, `药力余额 ${displayAmount(r.before)} → ${displayAmount(r.settlement.after)}`, ...receiptLines(r.settlement)];
  }
  const settled = r.action === 'settle' || r.action === 'finish';
  const spent = r.promotionFailed && r.items?.length ? r.items.map(item => `${item.name} ×${item.quantity}`).join('、') : undefined;
  const lines: BubbleSection['lines'] = settled ? [] : [spent ? `已消耗 ${spent}` : r.message];

  if (!r.progressUnit && ['start', 'settle', 'finish', 'breakthrough'].includes(r.action)) {
    lines.push('此笔进度按当时的旧版单位记录。');
  }
  if (settled) {
    lines.push(`实得进度 ${displayAmount(r.gain)}`);
    const refund = displayAmount(r.refund);

    if (refund !== '0' && refund !== '—') {
      lines.push(`返还药力 ${refund} · 药力余额 ${displayAmount(r.before)} → ${displayAmount(r.after)}`);
    }
  } else if (r.action === 'breakthrough' && r.promotionFailed) {
    lines.push(`损失进度：${displayAmount(r.progressLost ?? '0')}`, `下次成功率：${r.nextPromotionSuccessRate}%`);
  } else if (r.action === 'start') {
    if (typeof r.gain === 'string') {
      lines.push(`本轮扣药力 ${displayAmount(r.cost)} · 基础进度 ${displayAmount(r.gain)}`);
    }
    lines.push(`药力 ${displayAmount(r.before)} → ${displayAmount(r.after)}`);
  }
  if ((r.action === 'settle' || r.action === 'breakthrough') && r.statsAfter && r.statsBefore) {
    for (const [key, name] of statLabels) {
      const change = `${name} ${displayStat(key, r.statsBefore[key])} → ${displayStat(key, r.statsAfter[key])}`;

      lines.push(standaloneAdvance ? { bold: change } : change);
    }
  }
  if (!standaloneAdvance && !spent) {
    for (const item of r.items ?? []) {
      lines.push(`${item.name} ×${item.quantity}`);
    }
  }

  return lines;
}

export function quoteLines(q: TrainingQuote, action: TrainingAction['action']): string[] {
  if (action === 'breakthrough') {
    const lines =
      q.fromStageLabel && q.toStageLabel ? [`${q.fromStageLabel} → ${q.toStageLabel}`] : [q.message, `第 ${q.stageId} 阶 → 第 ${q.targetStageId} 阶`];

    if (q.promotionSuccessRate !== undefined) {
      lines.push(`当前成功率：${q.promotionSuccessRate}%`);
    }
    if (q.items?.length) {
      lines.push(`消耗 ${q.items.map(item => `${item.name} ×${item.quantity}`).join('、')}`);
    }

    return lines;
  }
  const lines = [q.message];

  if (action === 'start') {
    lines.push(`本轮扣药力 ${displayAmount(q.cost)} · 基础进度 ${displayAmount(q.gain)}`);
  }
  if (action === 'convert') {
    lines.push(`转化所得药力 ${displayAmount(q.gain)}`);
  }
  if (action === 'start' || action === 'convert') {
    lines.push(`药力余额 ${displayAmount(q.before)} → ${displayAmount(q.after)}`);
  }
  for (const item of q.items ?? []) {
    lines.push(`${item.name} ×${item.quantity}${action === 'convert' ? ' · 单价 ' + displayAmount(item.unitPower) + ' 药力' : ''}`);
  }

  return lines;
}

export const statLabels = [
  ['hp', '基础生命'],
  ['physicalDefense', '基础物防'],
  ['magicDefense', '基础法防'],
  ['antiCritRate', '抗暴率']
] as const;
