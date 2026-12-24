import type { BubbleInput, BubbleAction, BubbleSection } from '@src/response/presentation';

type Amount = { ore: number; stone: number };
type Line = {
  slotName?: string;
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
  oreCredit?: { Applied: number };
  mode: string;
  target?: number;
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
  refineMaterial?: number;
  refineStone?: number;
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

  if (rest.length || [...message].length > 80) { return null; }
  if (verb === '查询装备回执') { return a && !b && validRef(a) ? { mode: 'receipt', reference: a } : null; }
  if (verb === '确认升级装备' || verb === '确认分解装备') {
    const destroy = verb === '确认分解装备';

    if (!a || b || !validRef(a) || a.split('_')[2] !== (destroy ? 'ed' : 'eu') || [...message].length > 80) { return null; }

    return { mode: destroy ? 'break' : 'confirm', reference: a };
  }
  if (verb !== '升级装备') { return null; }
  if (!a) { return { mode: 'home' }; }
  if (a === '全身' && !b) { return { mode: 'all' }; }
  if (!positive(a)) { return null; }
  const id = Number(a);

  if (!b) { return { mode: 'one', id }; }
  if (b === '满') { return { mode: 'max', id }; }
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
    (p.oreCredit !== undefined && !nat(p.oreCredit?.Applied)) ||
    !Array.isArray(p.items) ||
    typeof p.realm !== 'string' ||
    typeof p.settled !== 'boolean' ||
    ![p.wallet, p.cost, p.remaining, p.next, p.refund, p.gap].every(amount) ||
    ![p.limit, p.steps, p.count, p.baseOre, p.refineStone ?? 0, p.refineMaterial ?? 0, p.totalOre, p.affordable].every(nat) ||
    (p.reference && (!validRef(p.reference) || [...('/确认升级装备 ' + p.reference)].length > 80)) ||
    (!['all', 'home'].includes(p.mode) && p.items.length !== 1) ||
    !p.items.every(
      x => x &&
        nat(x.id) &&
        x.id > 0 &&
        typeof x.name === 'string' &&
        (x.slotName === undefined || typeof x.slotName === 'string') &&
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
    for (const row of p.items) {
      const title = (row.slotName ? row.slotName + ' · ' : '') + object(row, row.from).title;
      const actions = row.skip ? [] : [btn('升一级', '/升级装备 ' + row.id)];

      if (!row.skip && row.from + 1 < p.limit) { actions.push(btn('升满', '/升级装备 ' + row.id + ' 满')); }
      sections.push({ title, id: row.id, lines: row.skip ? ['状态：' + row.skip] : [], actions });
    }

    return {
      title: '装备升级',
      sections,
      footer: [
        [
          ...(p.items.some(v => !v.skip) ? [btn('全身升级', '/升级装备 全身')] : []),
          btn('背包装备', '/储物袋 装备'),
          ...(!x ? [btn('一键装备', '/一键装备')] : [])
        ],
        [btn('返回我的装备', '/我的装备')]
      ]
    };
  }
  if (p.mode === 'break') {
    const lines = p.settled
      ? ['获得：' + cost({ ore: p.totalOre, stone: p.refund.stone + (p.refineStone ?? 0) }) + (p.refineMaterial ? '、精炼石 ' + p.refineMaterial : '')]
      : [
          '装备分解：矿石精华 ' + p.baseOre,
          ...(x.from ? ['升级返还：' + cost(p.refund)] : []),
          ...(p.refineStone ? ['精炼返还：精炼石 ' + p.refineMaterial + '、灵石 ' + p.refineStone] : []),
          '合计：' + cost({ ore: p.totalOre, stone: p.refund.stone + (p.refineStone ?? 0) }) + (p.refineMaterial ? '、精炼石 ' + p.refineMaterial : ''),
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

    if (!all && x) { lines.push('目标：+' + (p.mode === 'max' ? p.limit : p.mode === 'one' ? x.from + 1 : p.target)); }
    if (p.gap.stone) {
      lines.push(`灵石：需要 ${num(p.next.stone)}，现有 ${num(p.wallet.stone)}，还差 ${num(p.gap.stone)}`);
      actions.push(btn('探索秘境', '/探索秘境'));
    } else if (!p.gap.ore) { lines.push('状态：当前没有可升级的穿戴装备'); }
    if (p.gap.ore) { lines.push(`矿石精华：需要 ${num(p.next.ore)}，现有 ${num(p.wallet.ore)}，还差 ${num(p.gap.ore)}`); }
    if (p.affordable && x) {
      lines.push('当前最多可升至 +' + p.affordable);
      actions.unshift(btn('预览升至 +' + p.affordable, `/升级装备 ${x.id} ${p.affordable}`));
    }

    return {
      title: p.gap.stone || p.gap.ore ? '装备升级 · 材料不足' : '装备升级 · 未完成',
      status: 'skip',
      sections: [{ ...(!all && x ? object(x, x.from) : {}), lines, actions }],
      footer
    };
  }
  const lines: string[] = [];
  const actions: BubbleAction[] = [];
  const labels = ['物攻', '法攻', '物防', '法防', '生命', '速度'];

  if (all) {
    lines.push('境界：' + p.realm + ' · 上限 +' + p.limit, '本次：' + p.count + ' 件装备，共提升 ' + p.steps + ' 级');
    for (const row of p.items) {
      const title = (row.slotName?.length ? row.slotName : '装备') + ' · ' + row.name;

      lines.push(title + ' +' + row.from + (row.to !== row.from ? ' → +' + row.to : '（' + (row.skip?.length ? row.skip : '不变') + '）'));
    }
    const gains = labels.flatMap((label, i) => {
      const delta = p.items.reduce((n, row) => n + row.after[i] - row.before[i], 0);

      return delta > 0 ? [label + ' +' + num(delta)] : [];
    });

    for (let i = 0; i < gains.length; i += 2) { lines.push((i === 0 ? '装备提升：' : '') + gains.slice(i, i + 2).join(' · ')); }
    if (!gains.length) { lines.push('装备属性：本次取整后不变'); }
    if (!p.settled) { lines.push('顺序：低等级优先，同级按部位顺序'); }
  } else {
    lines.push('等级：+' + x.from + ' → +' + x.to);
    if (!p.settled) { lines.push('增幅：' + x.fromPercent + '% → ' + x.toPercent + '%'); }
    labels.forEach((label, i) => {
      const before = x.before[i],
        after = x.after[i],
        delta = after - before;

      if (!before && !after) { return; }
      if (p.settled) {
        if (delta) { lines.push(label + '：+' + num(delta)); }

        return;
      }
      lines.push(label + '：' + num(before) + (delta ? ' → ' + num(after) + '（+' + num(delta) + '）' : '（本次不变）'));
    });
    if (x.before.every((v, i) => v === x.after[i]) && (p.settled || !x.before.some(Boolean))) { lines.push('装备属性：本次取整后不变'); }
    if (p.settled && x.to === p.limit) { lines.push('状态：已达' + p.realm + '上限 +' + p.limit); }
  }
  if (p.oreCredit?.Applied) {
    lines.push('抵扣：宗门矿石精华 ×' + num(p.oreCredit.Applied) + ' · 分解按实付返还');
  }
  lines.push('消耗：' + cost(p.cost), '剩余：' + cost(p.remaining));
  if (p.gap.ore) { lines.push('下一步：还差矿石精华 ' + num(p.gap.ore)); }
  if (p.gap.stone) { lines.push('下一步：还差灵石 ' + num(p.gap.stone)); }
  if (p.reference) {
    lines.push('提示：升级后不可降级或继承');
    actions.push(btn(all ? '确认升级 ' + p.count + ' 件' : '确认升至 +' + x.to, '/确认升级装备 ' + p.reference));
    if (all) { actions.push(btn('改选单件', '/升级装备')); } else { actions.push(btn('指定等级', '/升级装备 ' + x.id + ' ', false)); }
    footer.unshift(btn('取消', '/我的装备'));
  }
  if (!all && x.to < p.limit) {
    if (p.settled) { actions.push(btn('再升一级', '/升级装备 ' + x.id)); }
    if (!p.settled || x.to + 1 < p.limit) { actions.push(btn('升至上限', `/升级装备 ${x.id} 满`)); }
  }
  if (p.settled) { footer.unshift(btn('我的装备', '/我的装备')); }

  return {
    title: (all ? '全身升级' : '装备升级') + (p.settled ? ' · 成功' : p.gap.ore || p.gap.stone ? ' · 本次可升' : ' · 确认'),
    status: p.settled ? 'done' : 'warn',
    sections: [{ ...(!all ? { title: x.name, id: x.id } : {}), lines, actions }],
    footer
  };
}
