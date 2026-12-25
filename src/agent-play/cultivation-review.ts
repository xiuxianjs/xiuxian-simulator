import { forecastFacts, type Forecast } from './meditation-forecast';

const day = 86400000;
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;

type Receipt = { day: string; dungeon: number; count: number; minutes: number; experience: number; atCap?: boolean; passExpired?: boolean };
type Evidence = { series: string; previous: string; from: string; buckets: Receipt[] | null; meditating: boolean; exploring: number };
export type ReviewBaseline = { dungeon: number; start: number; target: number; series: string; revision: string };

export function reviewTarget(message: string) {
  const match = /^\/目标跟进 观察 (打坐|秘境#([1-9]\d{0,9}))复盘 7天$/u.exec(message);

  if (!match) { return; }
  const dungeon = Number(match[2] ?? 0);

  if (dungeon > 2147483647) { throw Error('秘境编号超出范围'); }

  return { dungeon, title: match[1] + '七天实收复盘' };
}

function evidence(raw: unknown) {
  const data = raw as Evidence;

  if (typeof data?.meditating !== 'boolean' || !natural(data.exploring) || typeof data.series !== 'string' || typeof data.previous !== 'string') {
    throw Error('当前服务缺少复盘依据');
  }
  if (!data.series && data.buckets === null) { return data; }
  if (!data.series || !Array.isArray(data.buckets) || !data.buckets.length || data.buckets.length > 64 || !Number.isFinite(Date.parse(data.from))) {
    throw Error('实收记录不完整');
  }
  const seen = new Set<string>();

  for (const row of data.buckets) {
    const at = Date.parse(row.day);
    const key = at + '/' + row.dungeon;

    if ([row.atCap, row.passExpired].some(flag => flag !== undefined && typeof flag !== 'boolean')) {
      throw Error('结算依据无效');
    }
    const valid = [row.count, row.minutes, row.dungeon, row.experience].every(natural) && row.count > 0;

    if (!valid || !Number.isFinite(at) || at < Date.parse(data.from) || seen.has(key)) {
      throw Error('实收记录无效');
    }
    seen.add(key);
  }

  return data;
}

export function startReview(raw: unknown, dungeon: number, snapshot: unknown, revision: string, now: number): ReviewBaseline {
  const data = raw as Forecast;
  const current = evidence(snapshot);

  forecastFacts(data, dungeon || undefined);
  const start = Date.parse(data.start);
  const route = dungeon ? data.exploration?.routes?.find(r => r.days === 7) : data.routes?.find(r => r.days === 7 && r.sessionHours === 8);

  const ready = !data.active && !current.meditating && (!dungeon || (data.exploration?.status === 'projected' && !current.exploring));

  if (!ready || !route || !Number.isFinite(start) || start <= now || start > now + day) {
    throw Error('需先结束当前修炼并重新推演');
  }

  return { dungeon, start, target: route.experience, series: current.series, revision };
}

export function reviewProgress(base: ReviewBaseline, snapshot: unknown, revision: string, now: number) {
  const data = evidence(snapshot);
  const end = base.start + 7 * day;
  const done = now >= end;
  const benchmark = { series: 'cultivation-v1-' + base.dungeon, start: base.start, end, expected: base.target };
  const continuous = base.series ? base.series === data.series : data.series ? data.previous === base.revision : revision === base.revision;
  const pending = base.dungeon ? data.exploring === base.dungeon : data.meditating;
  const target = '每天8小时，七天预计修为+' + base.target + '。';
  const wait = pending ? '当前仍有未结算收益。' : '';

  if (!continuous || (data.series && Date.parse(data.from) > base.start)) {
    return { done, benchmark, summary: target + '记录不连续，实收未知。' + wait, next: '请核对结算记录，暂停偏差判断。' };
  }
  if (now < base.start) {
    return { done, benchmark, summary: target + '明日零点开始按到账日统计。', next: '只观察，不代为操作。' };
  }
  let xp = 0, minutes = 0, count = 0;
  let latest = -1, capped = -1, expired = false;
  const closedDays = Math.min(7, Math.floor((now - base.start) / day));
  const settledDays = new Set<number>();
  let closedMinutes = 0;

  for (const row of data.buckets ?? []) {
    const at = Date.parse(row.day);

    if (row.dungeon !== base.dungeon || at < base.start || at >= end) { continue; }
    if (at > now || (at - base.start) % day) { throw Error('实收日期无效'); }
    latest = Math.max(latest, at);
    if (row.atCap) { capped = Math.max(capped, at); }
    if (row.passExpired) { expired = true; }
    if (at < base.start + closedDays * day) {
      settledDays.add(at);
      closedMinutes += row.minutes;
    }
    xp += row.experience;
    minutes += row.minutes;
    count += row.count;
  }
  if (![xp, minutes, count].every(natural)) { throw Error('实收超出范围'); }
  const actual = count ? count + '次结算，计入' + minutes + '分钟，实收修为+' + xp + '。' : '暂无结算记录，实收未知。';
  const diff = done && count ? '较预测' + (xp >= base.target ? '+' : '') + (xp - base.target) + '。' : '';
  // A day without a settlement may be an ongoing session. Never infer missed
  // practice from a gap, or apply an expired bonus to the forecast twice.
  const short = closedDays === settledDays.size ? closedDays * 480 - closedMinutes : 0;
  const facts = [
    capped >= 0 ? '有结算触及修为上限。' : '',
    expired ? '通行证曾在修炼期间到期，原预测已按当时有效期计算。' : '',
    short > 0 ? '已结束日期的结算时长较计划少' + short + '分钟。' : ''
  ].join('');
  let next = '继续按到账日记录。';

  if (done) {
    next = '本期结束，跨期到账不计入。';
    if (capped >= 0 && capped === latest) { next += '下期先核对境界上限，再安排修炼。'; }
  } else if (pending) {
    next = '等待结算后再核对。';
  } else if (capped >= 0 && capped === latest) {
    next = '先核对当前境界和剩余修为空间，暂缓追加时长。';
  } else if (short > 0) {
    next = '剩余' + (7 - closedDays) + '天仍按每天8小时安排，不额外补时。';
  } else if (expired) {
    next = '后续按当前有效增益核对，不追加通行证预算。';
  }

  // The comparison covers credited receipts only. Incomplete periods and
  // unsettled sessions must not turn into a learned zero or a causal claim.
  const measured = done && count && !pending ? {
    actual: xp,
    check: capped >= 0 ? 'capacity' : short > 0 ? 'duration' : expired ? 'conditions' : 'unknown'
  } : {};

  return { done, benchmark: { ...benchmark, ...measured }, summary: target + actual + wait + diff + facts, next };
}
