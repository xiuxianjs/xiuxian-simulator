import { emailActionArguments } from './email-actions-robot-query';

export function emailDeleteArguments(text: string, batch: boolean) {
  const command = batch ? '一键删除邮件' : '删除邮件';
  const tail = text.replace(new RegExp(`^[!！/#＃]?${command}`), '').trim();
  const confirm = /^确认(?:\s+(.*))?$/.exec(tail);

  if (confirm) {
    return { reference: confirm[1]?.trim() ?? 'invalid' };
  }

  return batch ? (tail ? { reference: 'invalid' } : { preview: true }) : { ...emailActionArguments(text, '删除邮件'), preview: true };
}

const reference = /^r1_[0-9a-z]{1,13}_(ed|ea)_[0-9a-z]{1,13}_[a-f0-9]{24}$/;
const positive = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n > 0;

export function emailDeleteReceiptDecoder(batch: boolean, args: ReturnType<typeof emailDeleteArguments>) {
  return (value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) { throw new Error('删除邮件回执不完整'); }
    const row = value as Record<string, unknown>;

    if (typeof row.reference === 'string') {
      if (
        !('preview' in args) ||
        !reference.test(row.reference) ||
        row.reference.split('_')[2] !== (batch ? 'ea' : 'ed') ||
        !positive(row.count) ||
        row.confirmationExpiresInSeconds !== 60 ||
        typeof row.hasUnclaimedAttachments !== 'boolean' ||
        (!batch && (!('emailId' in args) || row.emailId !== args.emailId || !positive(row.emailId) || row.count !== 1)) ||
        (batch && (row.emailId !== undefined || row.hasUnclaimedAttachments))
      ) { throw new Error('删除预览无效'); }

      return {
        code: 'CONFIRM' as const,
        ref: row.reference,
        count: row.count,
        seconds: row.confirmationExpiresInSeconds,
        emailId: batch ? undefined : (row.emailId as number),
        hasUnclaimedAttachments: row.hasUnclaimedAttachments
      };
    }
    if (
      !('reference' in args) ||
      !positive(row.count) ||
      typeof row.deleted !== 'number' ||
      !Number.isSafeInteger(row.deleted) ||
      row.deleted < 0 ||
      row.deleted > row.count ||
      !positive(row.total) ||
      row.total < row.count ||
      (!batch && (!positive(row.emailId) || row.count !== 1)) ||
      (batch && row.emailId !== undefined)
    ) { throw new Error('删除结果未确认'); }

    return { code: 'DELETED' as const, count: row.count, deleted: row.deleted, emailId: batch ? undefined : (row.emailId as number) };
  };
}
