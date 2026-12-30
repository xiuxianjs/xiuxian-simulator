import { parseCompetitionActionResult } from './guild-competition-actions';

type Quote = { guildId: number; guildName: string; amount: number; odds: number; balance: number; total: number; limit: number; available: number };
type BetResponse =
  | { outcome: 'choices' | 'usage'; quote?: Quote }
  | { outcome: 'preview'; quote: Quote; reference: string }
  | { outcome: 'result'; receipt: { message: string }; message: string; quote?: Quote; balance?: number };
const referencePattern = /^r1_[a-z0-9]+_cb_[a-z0-9]+_[a-f0-9]{24}$/;

function parseQuote(value: unknown): Quote {
  const q = value as Quote;

  if (
    !q ||
    typeof q.guildName !== 'string' ||
    !Number.isFinite(q.odds) ||
    q.odds <= 0 ||
    ![q.guildId, q.amount, q.balance, q.total, q.limit, q.available].every(n => Number.isSafeInteger(n) && n >= 0) ||
    !q.guildId ||
    !q.limit ||
    q.total > q.limit ||
    q.available > q.balance ||
    q.amount > q.available
  ) {
    throw new Error('押注报价不完整');
  }

  return q;
}
export function parseRobotCompetitionBet(value: unknown): BetResponse {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('宗门大比押注响应不完整');
  }
  const row = value as Record<string, unknown>;

  if (row.outcome === 'choices' || row.outcome === 'usage') {
    return { outcome: row.outcome, ...(row.quote === undefined ? {} : { quote: parseQuote(row.quote) }) };
  }
  if (row.outcome === 'preview') {
    const quote = parseQuote(row.quote);

    if (!quote.amount || typeof row.reference !== 'string' || !referencePattern.test(row.reference)) {
      throw new Error('押注确认信息不完整');
    }

    return { outcome: 'preview', quote, reference: row.reference };
  }
  if (row.outcome !== 'result' || typeof row.message !== 'string') {
    throw new Error('宗门大比押注响应不完整');
  }

  const receipt = parseCompetitionActionResult(row.receipt);
  const data = row.receipt as { betInfo?: unknown; currency?: { afterAmount?: number } };

  if (data.betInfo === undefined) {
    return { outcome: 'result', receipt, message: row.message };
  }
  const balance = data.currency?.afterAmount;

  if (!Number.isSafeInteger(balance) || Number(balance) < 0) {
    throw new Error('押注余额回执不完整');
  }

  return { outcome: 'result', receipt, message: row.message, quote: parseQuote(data.betInfo), balance };
}
export function competitionBetArguments(text: string, follow = false) {
  const clean = text.trim().replace(/^(!|！|\/|#|＃)?\s*/, '');
  const confirmation = clean.match(follow ? /^追投宗门大比\s+确认\s+(\S+)$/ : /^押注宗门大比\s+确认\s+(\S+)$/);

  if (confirmation) {
    return { mode: 'confirm', reference: confirmation[1] };
  }
  const full = clean.match(follow ? /^追投宗门大比\s+(\d+)$/ : /^押注宗门大比\s+(\d+)\s+(\d+)$/);
  const choice = follow ? clean === '追投宗门大比' : clean.match(/^押注宗门大比\s+(\d+)$/);
  const numeric = (value: string) => (Number.isFinite(Number(value)) ? Number(value) : null);

  return {
    mode: full ? 'bet' : choice ? 'choices' : 'usage',
    guildId: !follow && full ? numeric(full[1]) : !follow && choice && typeof choice !== 'boolean' ? numeric(choice[1]) : null,
    preview: Boolean(full) || Boolean(choice),
    amount: full ? numeric(full[follow ? 1 : 2]) : null
  };
}
