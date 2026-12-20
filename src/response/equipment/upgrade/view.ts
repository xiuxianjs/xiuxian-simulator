import type { BubbleInput, BubbleAction, BubbleSection } from '@src/response/presentation';

type Amount = { ore: number; stone: number };
type Line = {
  id: number;
  name: string;
  from: number;
  to: number;
  before: number[];
  after: number[];
  skip?: string;
  locked: boolean;
  equipped: boolean;
  fromPercent: number;
  toPercent: number;
};
type Plan = {
  mode: string;
  limit: number;
  realm: string;
  items: Line[];
  wallet: Amount;
  cost: Amount;
  remaining: Amount;
  next: Amount;
  steps: number;
  count: number;
  reference?: string;
  settled: boolean;
  refund: Amount;
  baseOre: number;
  totalOre: number;
  affordable: number;
  gap: Amount;
};
const validRef = (s: string) => /^r1_[0-9a-z]+_(eu|ed)_[0-9a-z]+_[0-9a-f]{24}$/.test(s);
const positive = (s: string) => /^[1-9]\d*$/.test(s) && Number.isSafeInteger(Number(s));
export function upgradeCommand(message: string): Record<string, unknown> | null {
  const [verb, a, b, ...rest] = message
    .trim()
    .replace(/^[!！/#＃]/, '')
    .split(/\s+/);
  if (rest.length || [...message].length > 80) return null;
  if (verb === '查询装备回执') return a && !b && validRef(a) ? { mode: 'receipt', reference: a } : null;
  if (verb === '确认升级装备' || verb === '确认分解装备') {
    const destroy = verb === '确认分解装备';
    if (!a || b || !validRef(a) || a.split('_')[2] !== (destroy ? 'ed' : 'eu') || [...message].length > 80) return null;
    return { mode: destroy ? 'break' : 'confirm', reference: a };
  }
  if (verb !== '升级装备') return null;
  if (!a) return { mode: 'home' };
  if (a === '全身' && !b) return { mode: 'all' };
  if (!positive(a)) return null;
  const id = Number(a);
  if (!b) return { mode: 'one', id };
  if (b === '满') return { mode: 'max', id };
  const n = b.replace(/^\+/, '');
  return positive(n) ? { mode: 'target', id, target: Number(n) } : null;
}
const nat = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const amount = (a: Amount) => a && nat(a.ore) && nat(a.stone);
export function decodeUpgrade(raw: unknown): Plan {
  const p = raw as Plan;
  if (
    !p ||
    !['one', 'max', 'target', 'home', 'all', 'break'].includes(p.mode) ||
    !Array.isArray(p.items) ||
    typeof p.realm !== 'string' ||
    typeof p.settled !== 'boolean' ||
    ![p.wallet, p.cost, p.remaining, p.next, p.refund, p.gap].every(amount) ||
    ![p.limit, p.steps, p.count, p.baseOre, p.totalOre, p.affordable].every(nat) ||
    (p.reference && (!validRef(p.reference) || [...('/确认升级装备 ' + p.reference)].length > 80)) ||
    (!['all', 'home'].includes(p.mode) && p.items.length !== 1) ||
    !p.items.every(
      x =>
        x &&
        nat(x.id) &&
        x.id > 0 &&
        typeof x.name === 'string' &&
        [x.to, x.from, x.fromPercent, x.toPercent].every(nat) &&
        [x.before, x.after].every(a => Array.isArray(a) && a.length === 6 && a.every(nat))
    )
  ) {
    throw new Error('装备升级回执无效');
  }
  return p;
}
const btn = (label: string, command: string, autoEnter = true): BubbleAction => ({ label, command, autoEnter });
const back = btn('返回装备升级', '/升级装备');
const num = (v: number) => v.toLocaleString('zh-CN');
const cost = (a: Amount) => `矿石精华 ${num(a.ore)} · 灵石 ${num(a.stone)}`;
const object = (x: Line, l: number) => ({ title: x.name + (l ? ' +' + l : ''), id: x.id });
export function upgradeBubble(p: Plan): BubbleInput {
  const x = p.items[0];
  const home = p.mode === 'home',
    all = p.mode === 'all';
  const sections: BubbleSection[] = [];
  const footer = [back];
  if (home) {
    sections.push({
      lines: [`境界：${p.realm} · 上限 +${p.limit}`, '持有：' + cost(p.wallet), '说明：每级提升六项装备基础值 3%', ...(!x ? ['状态：当前未穿戴装备'] : [])]
    });
    for (const row of p.items)
      sections.push({ ...object(row, row.from), lines: row.skip ? ['状态：' + row.skip] : [], actions: row.skip ? [] : [btn('升级', '/升级装备 ' + row.id)] });
    return {
      title: '装备升级',
      sections,
      footer: [
        [...(p.items.some(v => !v.skip) ? [btn('全身升级', '/升级装备 全身')] : []), btn('背包装备', '/储物袋 装备')],
        [btn('返回我的装备', '/我的装备')]
      ]
    };
  }
  if (p.mode === 'break') {
    const lines = p.settled
      ? ['获得：' + cost({ ore: p.totalOre, stone: p.refund.stone })]
      : [
          '装备分解：矿石精华 ' + p.baseOre,
          '升级返还：' + cost(p.refund),
          '合计：' + cost({ ore: p.totalOre, stone: p.refund.stone }),
          '提示：分解后装备永久消失'
        ];
    return {
      title: p.settled ? '装备分解 · 成功' : '装备分解 · 确认',
      status: p.settled ? 'done' : 'warn',
      sections: [{ ...object(x, x.from), lines, actions: p.reference ? [btn('确认分解', '/确认分解装备 ' + p.reference), btn('取消', '/储物袋 装备')] : [] }],
      footer: [btn('返回装备背包', '/储物袋 装备')]
    };
  }
  if (!p.steps) {
    const lines: string[] = [];
    const actions: BubbleAction[] = [];
    if (p.gap.stone) {
      lines.push(`灵石：需要 ${num(p.next.stone)}，现有 ${num(p.wallet.stone)}，还差 ${num(p.gap.stone)}`);
      actions.push(btn('探索秘境', '/探索秘境'));
    } else if (!p.gap.ore) lines.push('状态：当前没有可升级的穿戴装备');
    if (p.gap.ore) lines.push(`矿石精华：需要 ${num(p.next.ore)}，现有 ${num(p.wallet.ore)}，还差 ${num(p.gap.ore)}`);
    if (p.affordable && x) actions.unshift(btn('预览升至 +' + p.affordable, `/升级装备 ${x.id} ${p.affordable}`));
    return { title: '装备升级 · 未完成', status: 'skip', sections: [{ lines, actions }], footer };
  }
  const lines: string[] = [];
  const actions: BubbleAction[] = [];
  if (all) {
    lines.push(`数量：${p.count} 件，共升 ${p.steps} 级`, '顺序：低等级优先，同级按部位顺序');
    for (const row of p.items) lines.push(`装备：${row.name} #${row.id} +${row.from}${row.to !== row.from ? ' → +' + row.to : ' · ' + (row.skip || '不变')}`);
  } else {
    lines.push(
      '状态：' + (x.equipped ? '已穿戴' : '背包') + (x.locked ? ' · 已锁定' : ''),
      `等级：+${x.from} → +${x.to} · 上限 +${p.limit}`,
      `增幅：${x.fromPercent}% → ${x.toPercent}%`
    );
    ['物攻', '法攻', '物防', '法防', '生命', '速度'].forEach((label, i) => lines.push(`${label}：${num(x.before[i])} → ${num(x.after[i])}`));
  }
  if (!all && p.settled && x.to === p.limit) lines.push(`状态：已达${p.realm}上限 +${p.limit}`);
  lines.push('消耗：' + cost(p.cost), '剩余：' + cost(p.remaining));
  if (p.gap.ore) lines.push('下一步：还差矿石精华 ' + num(p.gap.ore));
  if (p.gap.stone) lines.push('下一步：还差灵石 ' + num(p.gap.stone));
  if (p.reference) {
    lines.push('提示：升级后不可降级或继承');
    actions.push(btn(all ? '确认升级 ' + p.count + ' 件' : '确认升至 +' + x.to, '/确认升级装备 ' + p.reference));
    if (all) actions.push(btn('改选单件', '/升级装备'));
    else actions.push(btn('指定等级', '/升级装备 ' + x.id + ' ', false));
    footer.unshift(btn('取消', '/我的装备'));
  }
  if (!all && x.to < p.limit) {
    if (p.settled) actions.push(btn('再升一级', '/升级装备 ' + x.id));
    actions.push(btn('升至上限', `/升级装备 ${x.id} 满`));
  }
  if (p.settled) footer.unshift(btn('我的装备', '/我的装备'));
  return {
    title: (all ? '全身升级' : '装备升级') + (p.settled ? ' · 成功' : p.gap.ore || p.gap.stone ? ' · 本次可升' : ' · 确认'),
    status: p.settled ? 'done' : 'warn',
    sections: [{ ...(!all ? object(x, p.settled ? x.to : x.from) : {}), lines, actions }],
    footer
  };
}
