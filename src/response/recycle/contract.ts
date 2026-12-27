const reference = /^r1_[0-9a-z]{1,13}_rc_[0-9a-z]{1,13}_[a-f0-9]{24}$/;
const validId = (s: string) => /^[1-9]\d*$/.test(s) && Number.isSafeInteger(Number(s));

export function recycleCommand(
  text: string
): { action: string; category?: 'skill_book' | 'equipment'; id?: number; page?: number; reference?: string } | undefined {
  const raw = text.trim().replace(/^[!！/#＃]/, '');
  const [verb, kind, arg, ref, ...extra] = raw.split(/\s+/);

  if (!['回收', '回收说明', '回收明细', '确认回收', '取消回收'].includes(verb)) {
    return;
  }
  const usage = { action: 'usage' };

  if (extra.length || [...raw].length > 79) {
    return usage;
  }
  if (verb === '回收说明' && !kind) {
    return { action: 'rules' };
  }
  if (verb === '确认回收' || verb === '取消回收') {
    return !arg && reference.test(kind) ? { action: verb === '确认回收' ? 'confirm' : 'cancel', reference: kind } : usage;
  }
  if (verb === '回收' && !kind) {
    return { action: 'home' };
  }
  if (verb === '回收明细' && reference.test(kind) && !ref && (!arg || /^p[1-9]\d{0,3}$/.test(arg))) {
    return { action: 'detail', reference: kind, page: arg ? Number(arg.slice(1)) : 1 };
  }
  if (kind !== '本命物' && kind !== '功法' && kind !== '装备') {
    return usage;
  }
  const category = kind === '装备' ? { category: 'equipment' as const } : kind === '功法' ? { category: 'skill_book' as const } : {};

  if (verb === '回收明细' && validId(arg) && !ref) {
    return { ...category, action: 'detail', id: Number(arg) };
  }
  if (verb !== '回收' || ref) {
    return usage;
  }
  if (!arg || /^p[1-9]\d{0,6}$/.test(arg)) {
    return { ...category, action: 'list', page: arg ? Number(arg.slice(1)) : 1 };
  }

  return validId(arg) ? { ...category, action: 'quote', id: Number(arg) } : usage;
}

type Line = { jadeUnit?: number; crystal?: boolean; body: boolean; date: string; days: number; rate: number; unit: number; count: number; amount: number };
export type RecycleItem = {
  category?: string;
  ore?: number;
  refineMaterial?: number;
  stone?: number;
  jadeBody?: number;
  jadeMaterials?: number;
  jadeDao?: number;
  returned?: boolean;
  book?: boolean;
  id: number;
  name: string;
  grade: string;
  wash: number;
  upgraded: boolean;
  paid: number;
  crystalPaid?: number;
  crystalAmount?: number;
  count: number;
  amount: number;
  lines: Line[];
};
export type Result = {
  category?: string;
  book?: boolean;
  mode: string;
  item: RecycleItem;
  items: RecycleItem[];
  page: number;
  pages: number;
  total: number;
  reason: string;
  reference: string;
  balance: number;
  crystalBalance?: number;
};
const natural = (v: number) => Number.isSafeInteger(v) && v >= 0;
const positive = (v: number) => natural(v) && v > 0;
const invalid = (): never => {
  throw new Error('回收响应无效');
};

function checkItem(i: RecycleItem, full: boolean) {
  if (
    !i ||
    (i.category === 'equipment' && (i.book || i.upgraded || i.jadeDao)) ||
    [i.ore, i.refineMaterial, i.stone].some(n => n !== undefined && (i.category !== 'equipment' || !natural(n))) ||
    (i.book !== undefined && typeof i.book !== 'boolean') ||
    !positive(i.id) ||
    typeof i.name !== 'string' ||
    !i.name ||
    typeof i.grade !== 'string' ||
    !i.grade ||
    typeof i.upgraded !== 'boolean' ||
    !natural(i.wash) ||
    !natural(i.paid) ||
    (i.jadeBody !== undefined && !positive(i.jadeBody)) ||
    (i.jadeMaterials !== undefined && !positive(i.jadeMaterials)) ||
    (i.jadeDao !== undefined && (!positive(i.jadeDao) || i.jadeDao > i.paid)) ||
    !!i.jadeDao !== !!(i.jadeBody ?? i.jadeMaterials) ||
    (i.returned !== undefined && (typeof i.returned !== 'boolean' || (i.returned && !i.jadeBody))) ||
    !natural(i.amount) ||
    (i.crystalPaid !== undefined && !natural(i.crystalPaid)) ||
    (i.crystalAmount !== undefined && !natural(i.crystalAmount)) ||
    (!i.amount && !i.crystalAmount) ||
    i.amount > i.paid ||
    (i.crystalAmount ?? 0) > (i.crystalPaid ?? 0) ||
    !positive(i.count)
  ) {
    invalid();
  }
  if (
    full &&
    (!Array.isArray(i.lines) ||
      !i.lines.length ||
      i.lines.some(
        l => !l ||
          typeof l.body !== 'boolean' ||
          (l.crystal !== undefined && typeof l.crystal !== 'boolean') ||
          !/^\d{4}-\d{2}-\d{2}$/.test(l.date) ||
          !natural(l.days) ||
          !positive(l.rate) ||
          l.rate > 9000 ||
          l.rate < 2000 ||
          (l.jadeUnit !== undefined && (!positive(l.jadeUnit) || l.crystal === true || !i.jadeDao)) ||
          !positive(l.unit) ||
          !positive(l.count) ||
          !natural(l.amount)
      ))
  ) {
    invalid();
  }
}

export function parseRecycle(data: unknown, action: string, id?: number, book?: boolean, equipment = false) {
  const v = data as Result;

  if (!v || typeof v.mode !== 'string') {
    return invalid();
  }
  switch (v.mode) {
    case 'rules':
    case 'usage':
    case 'home':
      if (action !== v.mode) {
        invalid();
      }
      break;
    case 'list':
      if (action !== 'list' || !positive(v.page) || !positive(v.pages) || v.page > v.pages || !natural(v.total)) {
        invalid();
      }
      if (v.total === 0 && v.items === undefined) {
        v.items = [];
      }
      if (!Array.isArray(v.items) || v.items.length > 3 || !!v.items.length !== !!v.total) {
        invalid();
      }
      v.items.forEach(i => {
        checkItem(i, false);
        if (book !== undefined && (!!i.book !== book || (i.category === 'equipment') !== equipment)) {
          invalid();
        }
      });
      break;
    case 'quote':
    case 'detail':
      if (action !== v.mode || !reference.test(v.reference)) {
        invalid();
      }
      checkItem(v.item, true);
      if (
        (book !== undefined && (!!v.item.book !== book || (v.item.category === 'equipment') !== equipment)) ||
        (id !== undefined && v.item.id !== id) ||
        [...('/回收明细 ' + v.reference + ' p9999')].length > 80
      ) {
        invalid();
      }
      break;
    case 'done':
      if (!['confirm', 'cancel', 'detail'].includes(action) || !natural(v.balance)) {
        invalid();
      }
      checkItem(v.item, true);
      if (v.item.crystalAmount && !natural(v.crystalBalance ?? -1)) {
        invalid();
      }
      break;
    case 'blocked':
    case 'expired':
      if (typeof v.reason !== 'string' || !v.reason) {
        invalid();
      }
      break;
    case 'cancelled':
      if (!['confirm', 'cancel', 'detail'].includes(action)) {
        invalid();
      }
      break;
    default:
      return invalid();
  }

  return v;
}
