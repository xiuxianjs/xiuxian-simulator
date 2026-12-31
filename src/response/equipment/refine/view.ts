import type { BubbleInput, BubbleAction, BubbleSection } from '@src/response/presentation';
type Line = { id: number; name: string; slot: string; quality: number; progress: number; limit: number; maxCount?: number; skip?: string };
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

  if (rest.length || [...message].length > 80) { return null; }
  if (verb === '精炼概率') { return !a ? { mode: 'rates' } : positive(a) && !b ? { mode: 'rates', id: Number(a) } : null; }
  if (verb === '查询精炼回执' || verb === '确认精炼装备') { return a && !b && validRef(a) ? { mode: verb === '查询精炼回执' ? 'receipt' : 'confirm', reference: a } : null; }
  if (verb !== '精炼装备') { return null; }
  if (!a) { return { mode: 'home' }; }
  if (!positive(a)) { return null; }
  const id = Number(a);

  if (!b) { return { mode: 'detail', id }; }
  if (b === '晋升') { return { mode: 'promote', id }; }

  return positive(b) && Number(b) <= 310 ? { mode: 'batch', id, count: Number(b) } : null;
}
const nat = (x: number) => Number.isSafeInteger(x) && x >= 0;
const vector = (x: number[], size: number) => Array.isArray(x) && x.length === size && x.every(nat);
const label = (s: string) => typeof s === 'string' && !!s.trim() && !/[\r\n]/.test(s);
const line = (v: Line) => v &&
  nat(v.id) &&
  v.id > 0 &&
  label(v.name) &&
  typeof v.slot === 'string' &&
  nat(v.progress) &&
  (v.maxCount === undefined || (nat(v.maxCount) && v.maxCount <= 310)) &&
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
        (p.result ? !line(p.result) || p.result.id !== p.items[0].id || p.rolls.reduce((a, b) => a + b, 0) !== p.count : !validRef(p.reference ?? ''))
      : !!(p.result || p.reference || p.count))
  ) { throw Error('Invalid refinement plan'); }

  return p;
}
const btn = (label: string, command: string): BubbleAction => ({ label, command, autoEnter: true });
const back = btn('返回精炼', '/精炼装备');
const num = (n: number) => n.toLocaleString('zh-CN');
const tier = (q: number) => ['下品', '中品', '上品', '极品', '绝品', '圆满'][q - 95];
const stats = ['物攻', '法攻', '物防', '法防', '生命', '速度'];

function attributes(after: number[], before?: number[]) {
  const values = after.flatMap((value, i) => {
    const amount = value - (before?.[i] ?? 0);

    return amount > 0 ? [stats[i] + (before ? ' +' : ' ') + num(amount)] : [];
  });

  return values.filter((_, i) => i % 2 === 0).map((_, i) => values.slice(i * 2, i * 2 + 2).join(' · '));
}
function meter(v: Line) {
  if (v.quality === 100) { return '▰▰▰▰▰▰▰▰▰▰ 100%'; }
  const pct = Math.floor((v.progress * 100) / v.limit),
    n = Math.floor(pct / 10);

  return '▰'.repeat(n) + '▱'.repeat(10 - n) + ' ' + pct + '%';
}
function progress(v: Line, from?: Line) {
  if (v.skip && v.quality !== 100) { return ['状态：' + v.skip]; }
  if (v.quality === 100) { return [meter(v)]; }
  const previous = from ? from.progress + (from.quality === v.quality ? '' : '/' + from.limit) + ' → ' : '';

  return [`进度：${previous}${v.progress}/${v.limit}`, meter(v)];
}
export function refineBubble(p: Plan, returnID?: number): BubbleInput {
  const wallet = `精炼石 ${num(p.material)} · 灵石 ${num(p.stone)}`;

  if (p.mode === 'rates') {
 return {
      title: '精炼概率',
      sections: [{ lines: [...p.odds.map(o => `${o.name}：${o.chance}% · 进度 +${o.gain}`), '每次独立判定，进度满即晋品', '多余进度带入下一品，圆满即停'] }],
      footer: [returnID ? btn('返回该装备', '/精炼装备 ' + returnID) : back]
    };
}
  if (p.mode === 'home') {
 return {
      title: '装备精炼',
      sections: [
        { lines: ['持有：' + wallet, ...(!p.items.length ? ['状态：当前未穿戴装备'] : [])] },
        ...p.items.map(v => ({
          title: v.slot + ' · ' + v.name,
          id: v.id,
          lines: v.skip ? ['状态：' + v.skip] : progress(v),
          actions: v.skip ? [] : [btn('精炼' + v.slot, '/精炼装备 ' + v.id)]
        }))
      ],
      footer: [btn('装备背包', '/储物袋 装备'), btn('精炼概率', '/精炼概率')]
    };
}
  const x = p.items[0],
    v = p.result ?? x,
    cmd = '/精炼装备 ' + x.id;
  const lines: BubbleSection['lines'] = [];
  const actions: BubbleAction[] = [];
  const sections = [{ title: v.name, id: v.id, lines, actions }];
  const rates = btn('精炼概率', '/精炼概率 ' + x.id);
  const delta = attributes(p.after, p.before);
  const benefit = delta.length ? delta : ['六项属性取整后不变'];
  const promoted = v.quality > x.quality;
  const full = v.quality === 100;
  const promote = btn('晋升一品', cmd + ' 晋升');
  const quick = (prefix: string) => [1, 10, 50].filter(n => n <= (v.maxCount ?? 1)).map(n => btn(prefix + n + '次', cmd + ' ' + n));

  if (p.result) {
    const criticals = p.odds
      .slice(1)
      .flatMap((o, i) => (p.rolls[i + 1] ? [`${o.name} ×${p.rolls[i + 1]} · 进度 +${p.rolls[i + 1] * o.gain}`] : []))
      .reverse();

    if (promoted) { lines.push(`品质：${tier(x.quality)} → ${tier(v.quality)}`); }
    lines.push(...progress(v, x), '', `精炼：${p.count} 次 · 触发进度 +${p.gain}`);
    if (p.rolls[0]) { lines.push(`${p.odds[0].name}：${p.rolls[0]} 次`); }
    for (const text of criticals) { lines.push({ bold: text }); }
    if (promoted) { lines.push('', { bold: '属性提升' }, ...benefit); }
    lines.push('', `消耗：精炼石 ${p.count} · 灵石 ${num(p.cost)}`, '剩余：' + wallet);
    if (full) {
      lines.push('状态：此装备已达最高品质');

      return { title: '装备精炼 · 功成圆满', status: 'done', sections, footer: [btn('查看装备', cmd), btn('精炼其他装备', '/精炼装备')] };
    }
    if (promoted) { return { title: '装备精炼 · 晋品成功', status: 'done', sections, footer: [btn('继续精炼', cmd), btn('我的装备', '/我的装备'), back] }; }
    actions.push(...quick('继续').slice(0, 2), promote);

    return { title: '装备精炼 · 成功', status: 'done', sections, footer: [rates, back] };
  }
  if (v.skip) {
    lines.push('状态：' + v.skip);
    if (full) { lines.push(...progress(v), ...attributes(p.before)); }

    return { title: '装备精炼 · 详情', sections, footer: [btn('我的装备', '/我的装备'), back] };
  }
  const target = tier(x.quality + 1);

  if (p.reference) {
    const oneTier = p.mode === 'promote';

    lines.push(
      ...progress(v),
      oneTier ? '目标：晋升' + target : '目标：连续精炼，圆满即停',
      '',
      { bold: '升至' + target + '后' },
      ...benefit,
      '',
      `最多精炼：${p.count} 次`,
      `精炼石：最多 ${p.count} · 持有 ${num(p.material)}`,
      `灵石：最多 ${num(p.cost)} · 持有 ${num(p.stone)}`,
      oneTier ? '晋品即停，按实际次数扣费' : '按实际次数扣费，可连续晋品',
      '确认后不可撤销，预览 60 秒有效'
    );
    actions.push(btn('确认精炼', '/确认精炼装备 ' + p.reference), btn('取消', cmd));

    return { title: '装备精炼 · 确认', sections, footer: [back] };
  }
  lines.push(
    `品质：${x.quality}% → ${x.quality + 1}%`,
    ...progress(v),
    '',
    { bold: '晋品收益' },
    ...benefit,
    '',
    `每次：精炼石 1 · 灵石 ${num(p.price)}`,
    '持有：' + wallet
  );
  actions.push(...quick('精炼'));

  return { title: '装备精炼 · 详情', sections, footer: [promote, rates, back] };
}

export function receiptSummary(v: Line, count: number, cost: number): BubbleInput {
  return {
    title: '装备精炼 · 已结算',
    sections: [
      {
        title: v.name,
        id: v.id,
        lines: [v.quality === 100 ? '已臻圆满' : `品质：${v.quality}% · 进度：${v.progress}/${v.limit}`, `消耗：精炼石 ${count} · 灵石 ${num(cost)}`]
      }
    ],
    footer: [back]
  };
}

export function decodeRefineReceipt(raw: unknown): { plan: Plan } | { summary: BubbleInput } {
  const p = raw as Plan;
  const v = p?.result;

  if (
    !v ||
    !['batch', 'promote'].includes(p.mode) ||
    !Array.isArray(p.items) ||
    p.items.length !== 1 ||
    !line(p.items[0]) ||
    !!p.items[0].skip ||
    !line(v) ||
    v.id !== p.items[0].id ||
    (v.quality === 100 && (v.progress !== 0 || v.limit !== 0)) ||
    v.quality < p.items[0].quality ||
    v.quality > 100 ||
    (v.quality < 100 && !!v.skip) ||
    (v.quality === p.items[0].quality && v.progress <= p.items[0].progress) ||
    !nat(p.count) ||
    !p.count ||
    p.count > 310 ||
    !nat(p.price) ||
    !p.price ||
    !nat(p.cost) ||
    p.cost !== p.count * p.price
  ) {
    throw Error('Invalid refinement receipt');
  }
  // The receipt can prove the debit and final state without the breakdown used by the detailed view.
  if ([p.odds, p.rolls, p.before, p.after].some(value => value === null || value === undefined)) {
    return { summary: receiptSummary(v, p.count, p.cost) };
  }

  return { plan: decodeRefine(raw) };
}
