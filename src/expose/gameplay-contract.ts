import { ExposeError, type ExposeValueSchema } from 'alemonjs';
import { object } from './schema';

export const positiveId = { type: 'integer' as const, minimum: 1, maximum: Number.MAX_SAFE_INTEGER };
export const reference = { type: 'string' as const, minLength: 1, maxLength: 64 };
export const choice = (...values: string[]): ExposeValueSchema => ({ type: 'string', enum: values });
export const optionalFields = (properties: Record<string, ExposeValueSchema>) => object(properties, Object.keys(properties));
export const passthrough = (value: unknown) => value;

export function checkReference(value: string, ...kinds: string[]) {
  const match = /^r1_[a-z0-9]{1,13}_([a-z]+)_[a-z0-9]{1,13}_[a-f0-9]{24}$/.exec(value);

  if (!match || !kinds.includes(match[1])) {
    throw new ExposeError('INVALID_INPUT', '请使用本操作原预览返回的完整确认引用');
  }
}
