import { parseGuildWorkflow } from './guild-workflow';
import { parseGuildImpeach } from './guild-impeach';

export function parseRobotGuildDissolve(value: unknown) {
  const data = parseGuildWorkflow({ action: 'dissolve' }, 0, value);

  if (data.outcome === 'not_joined') {
    throw new Error('解散宗门响应不完整');
  }

  return data;
}
export function parseRobotGuildImpeach(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('弹劾响应不完整');
  }
  const row = value as Record<string, unknown>;

  if (row.outcome === 'preview') {
    const quote = row.quote as Record<string, unknown>;

    if (
      !quote ||
      typeof quote.name !== 'string' ||
      !quote.name ||
      typeof quote.actorRole !== 'string' ||
      !quote.actorRole ||
      typeof quote.reference !== 'string' ||
      !/^r1_[a-z0-9]+_gi_[a-z0-9]+_[a-f0-9]{24}$/.test(quote.reference) ||
      [...('/弹劾宗主 确认 ' + quote.reference)].length > 80 ||
      typeof quote.requiredCount !== 'number' ||
      !Number.isSafeInteger(quote.requiredCount) ||
      quote.requiredCount < 1 ||
      (quote.impeachCount !== undefined && (!Number.isSafeInteger(quote.impeachCount) || Number(quote.impeachCount) < 0)) ||
      (quote.inactiveHours !== undefined && (!Number.isSafeInteger(quote.inactiveHours) || Number(quote.inactiveHours) < 0))
    ) {
      throw new Error('弹劾预览不完整');
    }

    return {
      outcome: 'preview' as const,
      name: quote.name,
      role: quote.actorRole,
      reference: quote.reference,
      count: Number(quote.impeachCount ?? 0),
      required: quote.requiredCount,
      hours: quote.inactiveHours
    };
  }
  const data = parseGuildImpeach(row.receipt);

  if (typeof row.message !== 'string') {
    throw new Error('弹劾响应不完整');
  }

  return { ...data, message: row.message };
}
