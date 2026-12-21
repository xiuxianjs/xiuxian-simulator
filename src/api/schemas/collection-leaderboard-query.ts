import { number, record, text } from './ranking-values';

export type CollectionLeaderboardEntry = ReturnType<typeof parseEntry>;

function parseEntry(value: unknown) {
  const row = record(value);
  const rank = number(row.rank);
  const playerId = number(row.playerId);
  const level = number(row.level);
  const exp = number(row.exp);
  const unlocked = number(row.unlocked);
  const score = number(row.score ?? 0);
  const progress = number(row.progress ?? 0);
  const hidden = row.hidden === true;
  const balance = row.balance === undefined ? undefined : text(row.balance);

  if ((balance !== undefined && !/^[1-9]\d{0,18}$/u.test(balance)) || (hidden && (playerId !== 0 || balance !== undefined))) {
    throw new Error('排行榜余额无效');
  }

  if (rank < 1 || (!hidden && playerId < 1) || level < 0 || exp < 0 || unlocked < 0 || score < 0 || progress < 0) {
    throw new Error('排行榜条目无效');
  }

  const metric = row.value === undefined ? '0' : text(row.value);

  if (!/^-?\d{1,19}$/u.test(metric)) {
    throw new Error('宗门榜数值无效');
  }

  return { metric, rankChange: number(row.rankChange ?? 0), rank, playerId, name: text(row.name), level, exp, unlocked, score, progress, balance, hidden };
}

export function parseCollectionLeaderboard(value: unknown, guild = false) {
  const result = record(value);

  if (!Array.isArray(result.items) || result.items.length > 10) {
    throw new Error('排行榜列表无效');
  }

  const page = number(result.page);
  const total = number(result.total);
  const totalPages = number(result.totalPages);

  if (page < 1 || page > totalPages || totalPages > (guild ? 10 : 5) || total < 0 || total > 50) {
    throw new Error('排行榜分页无效');
  }

  return {
    gap: result.gap === undefined ? '' : text(result.gap),
    items: result.items.map(parseEntry),
    self: result.self === null ? null : parseEntry(result.self),
    scope: result.scope === undefined ? '' : text(result.scope),
    battlefield: result.battlefield === undefined ? undefined : number(result.battlefield),
    page,
    total,
    totalPages
  };
}
