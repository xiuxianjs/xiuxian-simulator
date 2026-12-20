import type { BubbleInput, BubbleAction } from '@src/response/presentation';
type Line = { id: number; name: string; slot: string; quality: number; progress: number; limit: number; skip?: string };
type Plan = {
  mode: string;
  items: Line[];
  odds: { chance: number; gain: number; name: string }[];
  material: number;
  stone: number;
  price: number;
  count: number;
  cost: number;
  before: number[];
  after: number[];
  rolls: number[];
  gain: number;
  result?: Line;
  reference?: string;
};
const validRef = (s: string) => /^r1_[0-9a-z]+_er_[0-9a-z]+_[0-9a-f]{24}$/.test(s);
const positive = (s: string) => /^[1-9]\d*$/.test(s) && Number.isSafeInteger(Number(s));
export function refineCommand(message: string): Record<string, unknown> | null {
  const [verb, a, b, ...rest] = message
    .trim()
    .replace(/^[!！/#＃]/, '')
    .split(/\s+/);
  if (rest.length || [...message].length > 80) return null;
  if (verb === '精炼概率' && !a) return { mode: 'rates' };
  if (verb === '查询精炼回执' || verb === '确认精炼装备')
    return a && !b && validRef(a) ? { mode: verb === '查询精炼回执' ? 'receipt' : 'confirm', reference: a } : null;
  if (verb !== '精炼装备') return null;
  if (!a) return { mode: 'home' };
  if (!positive(a)) return null;
  const id = Number(a);
  if (!b) return { mode: 'detail', id };
  if (b === '晋升') return { mode: 'promote', id };
  return positive(b) && Number(b) <= 310 ? { mode: 'batch', id, count: Number(b) } : null;
}
const nat = (x: number) => Number.isSafeInteger(x) && x >= 0;
const vector = (x: number[], size: number) => Array.isArray(x) && x.length === size && x.every(nat);
const label = (s: string) => typeof s === 'string' && !!s.trim() && !/[\r\n]/.test(s);
const line = (v: Line) =>
  v &&
  nat(v.id) &&
  v.id > 0 &&
  label(v.name) &&
  typeof v.slot === 'string' &&
  nat(v.progress) &&
  nat(v.limit) &&
  nat(v.quality) &&
  (v.skip !== undefined ? label(v.skip) : v.quality >= 95 && v.quality < 100 && v.limit > v.progress);
export function decodeRefine(raw: unknown): Plan {
  const p = raw as Plan;
  if (
    !p ||
    !['home', 'detail', 'batch', 'promote', 'rates'].includes(p.mode) ||
    !Array.isArray(p.items) ||
    !p.items.every(line) ||
    !Array.isArray(p.odds) ||
    p.odds.length !== 4 ||
    !p.odds.every(o => o && label(o.name) && nat(o.chance) && nat(o.gain)) ||
    p.odds.reduce((n, o) => n + o.chance, 0) !== 100 ||
    ![p.material, p.stone, p.price, p.cost, p.count, p.gain].every(nat) ||
    p.count > 310 ||
    p.cost !== p.price * p.count ||
    !vector(p.rolls, 4) ||
    !vector(p.before, 6) ||
    !vector(p.after, 6) ||
    (!['home', 'rates'].includes(p.mode) && p.items.length !== 1) ||
    (['batch', 'promote'].includes(p.mode)
      ? !p.count ||
        !p.price ||
        (p.result ? !line(p.result) || p.result.id !== p.items[0].id || p.rolls.reduce((a, b) => a + b, 0) !== p.count : !validRef(p.reference || ''))
      : !!(p.result || p.reference || p.count))
  )
    throw Error('Invalid refinement plan');
  return p;
}
const btn = (label: string, command: string): BubbleAction => ({ label, command, autoEnter: true });
const back = btn('返回精炼', '/精炼装备');
const rates = btn('精炼概率', '/精炼概率');
function bar(v: Line) {
  if (v.skip) return v.skip;
  const n = Math.floor((10 * v.progress) / v.limit);
  return '▰'.repeat(n) + '▱'.repeat(10 - n) + ` ${v.progress}/${v.limit}（${Math.floor((100 * v.progress) / v.limit)}%）`;
}
const num = (n: number) => n.toLocaleString('zh-CN');
export function refineBubble(p: Plan): BubbleInput {
  const wallet = `精炼石 ${num(p.material)} · 灵石 ${num(p.stone)}`;
  if (p.mode === 'rates')
    return {
      title: '精炼概率',
      sections: [{ lines: [...p.odds.map(o => `${o.name} ${o.chance}% · 进度 +${o.gain}`), '每次独立判定，进度满即晋品', '多余进度带入下一品，圆满即停'] }],
      footer: [back]
    };
  if (p.mode === 'home')
    return {
      title: '装备精炼',
      sections: [
        { lines: [wallet, ...(!p.items.length ? ['当前未穿戴装备'] : [])] },
        ...p.items.map(v => ({ lines: [`${v.slot} · ${v.name} #${v.id}`, bar(v)], actions: v.skip ? [] : [btn('精炼' + v.slot, '/精炼装备 ' + v.id)] }))
      ],
      footer: [btn('装备背包', '/储物袋 装备'), rates]
    };
  const x = p.items[0],
    v = p.result || x,
    cmd = '/精炼装备 ' + x.id;
  const lines = [v.name + ' #' + v.id, bar(v)];
  const actions: BubbleAction[] = [];
  const delta = p.after.flatMap((a, i) => (a > p.before[i] ? [['物攻', '法攻', '物防', '法防', '生命', '速度'][i] + ' +' + (a - p.before[i])] : []));
  if (p.result) {
    lines.unshift(`实际精炼 ${p.count} 次 · 触发进度 +${p.gain}`, p.odds.flatMap((o, i) => (p.rolls[i] ? [o.name + ' ×' + p.rolls[i]] : [])).join(' · '));
    if (v.quality > x.quality) lines.push(`品质 ${x.quality}% → ${v.quality}%`, delta.join(' · ') || '本次晋品六项数值取整后不变');
    lines.push(`消耗：精炼石 ${p.count} · 灵石 ${num(p.cost)}`, '剩余：' + wallet);
  } else if (p.reference) {
    lines.push(
      p.mode === 'promote' ? '晋升一品即停，圆满后不再累积' : '可连续晋品，圆满即停',
      `最多 ${p.count} 次 · 按实际次数扣除`,
      `最多消耗：精炼石 ${p.count} · 灵石 ${num(p.cost)}`,
      '持有：' + wallet,
      '确认后不可撤销，预览 60 秒有效'
    );
    return { title: '装备精炼 · 确认', sections: [{ lines, actions: [btn('确认精炼', '/确认精炼装备 ' + p.reference), btn('取消', cmd)] }], footer: [back] };
  } else if (!v.skip)
    lines.push(
      `品质 ${x.quality}% → ${x.quality + 1}%`,
      '晋品后：' + (delta.join(' · ') || '六项取整后不变'),
      `每次：精炼石 1 · 灵石 ${num(p.price)}`,
      '持有：' + wallet
    );
  if (!v.skip) actions.push(...[1, 10, 50].map(n => btn('精炼' + n + '次', cmd + ' ' + n)), btn('晋升一品', cmd + ' 晋升'));
  return { title: p.result ? '装备精炼 · 完成' : '装备精炼 · 详情', sections: [{ lines, actions }], footer: [rates, back] };
}
