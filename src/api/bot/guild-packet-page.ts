import type { GuildMyRedPacketsQueryData } from '../schemas/guild-my-red-packets-query';
import type { GuildRedPacketQueryItem } from '../schemas/guild-red-packets-query';
import { parseGuildMyRedPackets } from './guild-my-red-packets-queries';
import { parseGuildRedPackets } from './guild-red-packets-queries';

type Claim = Omit<GuildRedPacketQueryItem, 'currencyType' | 'packetCount' | 'claimedCount' | 'expiresAt'>;
type Sent = Pick<GuildMyRedPacketsQueryData['packets'][number], 'id' | 'currencyName' | 'perAmount' | 'packetCount' | 'claimedCount' | 'statusText' | 'canRecycle' | 'recycleAmount'>;
type PacketPage<T> = { guildName: string | null; total: number; items: T[] };

function packetPage<T extends Claim | Sent>(
  value: unknown,
  page: number,
  legacy: (raw: unknown) => { guildName: string | null; packets: T[] },
  parse: (row: Record<string, unknown>) => T
): PacketPage<T> {
  const size = 5;
  const data = value as Record<string, unknown> | null;

  if (data?.items === undefined) {
    const { guildName, packets } = legacy(value);
    const offset = (page - 1) * size;

    return { guildName, total: packets.length, items: packets.slice(offset, offset + size) };
  }

  const { guildName, total, items } = data;

  if (data.page !== page || (guildName !== null && typeof guildName !== 'string') ||
    typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0 || total > 20 ||
    !Array.isArray(items) || items.length !== Math.max(0, Math.min(size, total - (page - 1) * size))) {
    throw new Error('红包页数据不完整');
  }

  return {
    guildName,
    total,
    items: items.map(row => {
      if (!row || !Number.isSafeInteger(row.id) || !Number.isSafeInteger(row.perAmount) || typeof row.currencyName !== 'string') {
        throw new Error('红包字段不完整');
      }

      return parse(row);
    })
  };
}

export function parseClaimPacketPage(value: unknown, page: number) {
  return packetPage<Claim>(value, page, raw => {
    const data = parseGuildRedPackets(raw);

    return { ...data, packets: data.packets.map(p => p.expiresAt ? p : { ...p, remainingTimeText: '' }) };
  }, row => {
    if (!Number.isSafeInteger(row.remaining) || typeof row.remainingTimeText !== 'string' ||
      typeof row.canClaim !== 'boolean' || typeof row.claimStatus !== 'string' ||
      (row.senderId !== undefined && !Number.isSafeInteger(row.senderId)) ||
      (row.senderName !== undefined && typeof row.senderName !== 'string') ||
      !Number.isSafeInteger(row.remainingAmount)) {
      throw new Error('可领红包字段不完整');
    }

    return row as Claim;
  });
}

export function parseSentPacketPage(value: unknown, page: number) {
  return packetPage<Sent>(value, page, parseGuildMyRedPackets, row => {
    if (!Number.isSafeInteger(row.packetCount) || !Number.isSafeInteger(row.claimedCount) ||
      typeof row.statusText !== 'string' || typeof row.canRecycle !== 'boolean' ||
      (row.recycleAmount !== undefined && !Number.isSafeInteger(row.recycleAmount))) {
      throw new Error('已发红包字段不完整');
    }

    return { ...row, recycleAmount: row.recycleAmount ?? 0 } as Sent;
  });
}
