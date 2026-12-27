// Keep old single-command receipts readable, but never report a partial batch as a success.
export function claimReceipts<T>(value: unknown, batch: boolean, decode: (row: unknown) => T): T[] {
  if (!batch) {
    return [decode(value)];
  }
  const rows = (value as { claims?: unknown } | null)?.claims;

  if (!Array.isArray(rows) || !rows.length) {
    throw new Error('批领回执不完整，请返回奖励页核对。');
  }

  return rows.map(decode);
}
