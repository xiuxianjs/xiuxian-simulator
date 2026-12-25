import { formatGameTime, parseGameTime } from '../utils/gameTime';
import { mentionsRetiredFeature } from '../response/retiredFeatures';

type Progress = {
  reason: string;
  alreadyMeditating: boolean;
  elapsedMinutes: number;
  expSoFar: number;
  dailyRemaining: number;
  hasSeclusionPassBonus: boolean;
  expBonusRate: number;
  config: { INTERVAL_MINUTES: number; DAILY_QI_CAP: number };
  observation?: { startedAt: number; asOf: number; passUntil?: number };
};
export type Sample = {
  prior?: Finding;
  start: number;
  at: number;
  until: number;
  bonus: number;
  interval: number;
  periods: number;
  xp: number;
};
type Finding = { key: string; text: string };
type Report = { sample?: Sample; findings: Finding[]; summary: string; next: string; validUntil?: number };
const integer = (v: number) => Number.isSafeInteger(v) && v >= 0;

// Only compare estimates from one session. The bonus component can be
// attributed to expiry; the total also includes other independent effects.
export function meditationReport(data: unknown, last?: Sample): Report {
  const p = data as Progress;
  const idle = { findings: [], summary: '当前没有闭关。', next: '下次闭关时重新建立基线。' };

  if (p?.reason === 'not_started' || p?.reason === 'daily_qi_limit') {
    return idle;
  }
  if (p?.reason !== 'active' || p.alreadyMeditating !== true) {
    throw new Error('闭关状态无效');
  }
  const o = p.observation;
  const interval = p.config?.INTERVAL_MINUTES;
  const cap = p.config?.DAILY_QI_CAP;

  if (
    !o ||
    ![o.startedAt, o.asOf, o.passUntil ?? 0, p.elapsedMinutes, p.expSoFar, p.dailyRemaining, interval, cap].every(integer) ||
    !o.startedAt ||
    !interval ||
    !cap ||
    p.dailyRemaining > cap ||
    o.asOf < o.startedAt + p.elapsedMinutes * 60000 ||
    !Number.isFinite(p.expBonusRate) ||
    p.expBonusRate < 0 ||
    p.hasSeclusionPassBonus !== (o.passUntil ?? 0) > o.asOf ||
    p.hasSeclusionPassBonus !== p.expBonusRate > 0
  ) {
    throw new Error('闭关统计不完整');
  }
  const sample: Sample = {
    start: o.startedAt,
    at: o.asOf,
    until: o.passUntil ?? 0,
    bonus: p.expBonusRate,
    interval,
    periods: Math.floor(p.elapsedMinutes / interval),
    xp: p.expSoFar
  };
  const findings: Finding[] = [];
  const same = last?.start === sample.start && last.interval === interval;

  if (same && sample.at < last.at) {
    throw new Error('闭关快照已过时');
  }
  if (same && last.bonus > sample.bonus && !sample.bonus) {
    const expired = last.until === sample.until && last.at < last.until && sample.at >= last.until;
    const before = last.xp / Math.max(1, last.periods);
    const after = sample.xp / Math.max(1, sample.periods);

    if (!last.periods || !sample.periods || sample.periods < last.periods) {
      findings.push({ key: 'window', text: '统计时间不足或可比较的周期缩短，无法判断修为变化。每个完整周期为 ' + interval + ' 分钟。' });
    } else if (after < before) {
      const evidence = '每 ' + interval + ' 分钟预估修为从 ' + Number(before.toFixed(2)) + ' 降至 ' + Number(after.toFixed(2)) + '。';

      findings.push(
        expired
          ? {
              key: 'pass',
              text: evidence + '金手指于 ' + formatGameTime(last.until) + '（北京时间）到期，修为加成 +' + Number((last.bonus * 100).toFixed(2)) + '% 已失效。'
            }
          : { key: 'unknown', text: evidence + '增益期限不一致，原因待核对。' }
      );
    }
  } else if (same && last.periods && sample.periods >= last.periods && sample.xp / sample.periods < Math.floor(last.xp / last.periods)) {
    findings.push({ key: 'unknown', text: '每周期预估修为下降，未查到对应的增益到期证据。' });
  }
  if (same && last.prior && !findings.length && last.periods === sample.periods && last.xp === sample.xp && last.bonus === sample.bonus) {
    findings.push(last.prior);
  }
  if (findings.length) {
    sample.prior = findings[0];
  }
  if (!p.dailyRemaining) {
    findings.push({ key: 'qi', text: '按当前闭关预估，今日真气剩余额度为 0，已达上限 ' + cap + '。' });
  }

  return {
    sample,
    findings,
    summary: findings.map(f => f.text).join(' ') || '闭关中，暂无新的异常。',
    next: findings.length ? '请核对闭关进度和增益明细，实际收益以结算为准。' : '继续观察完整周期、金手指期限和真气额度。'
  };
}

export function deadlineReport(data: unknown, now: number): Report {
  if (!Array.isArray(data)) {
    throw new Error('活动列表无效');
  }
  const events = data
    .flatMap(row => {
      const start = parseGameTime(row?.startTime)?.valueOf();
      const end = parseGameTime(row?.endTime)?.valueOf();

      if (!Number.isSafeInteger(row?.eventId) || row.eventId < 1 || typeof row.eventTitle !== 'string' || !start || !end || end <= start) {
        throw new Error('活动期限无效');
      }
      if (start > now || end <= now || end - now > 3600000 || mentionsRetiredFeature(row.eventTitle)) {
        return [];
      }
      const title = row.eventTitle.replace(/[\r\n]/gu, ' ').slice(0, 48);

      return [{ key: row.eventId + '-' + end, end, text: '「' + title + '」将于 ' + formatGameTime(end) + '（北京时间）结束。' }];
    })
    .sort((a, b) => a.end - b.end || a.key.localeCompare(b.key));

  return {
    findings: events,
    summary: events.length
      ? events
          .slice(0, 3)
          .map(e => e.text)
          .join(' ') + (events.length > 3 ? '共 ' + events.length + ' 项。' : '')
      : '一小时内暂无即将结束的限时活动。',
    next: events.length ? '请用 /限时活动 核对活动规则和剩余时间。' : '只在活动结束前一小时内提醒。',
    ...(events.length ? { validUntil: events[0].end } : {})
  };
}
