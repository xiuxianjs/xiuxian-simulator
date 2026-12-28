import { requestBackend } from './client';
import type { PopularityQueryEntry } from '../schemas/popularity-query';

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('人气榜接口格式不完整');
  }

  return value as Record<string, unknown>;
}
function text(value: unknown): string {
  if (typeof value !== 'string') {
    throw new Error('人气榜接口缺少文本字段');
  }

  return value;
}
function number(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error('人气榜接口缺少数值字段');
  }

  return value;
}
export async function getBackendPopularity(bid: string | undefined, uid: number) {
  if (!bid) {
    throw new Error('查询缺少平台身份');
  }

  return parseBackendPopularity(await requestBackend(bid, 'get_players_id_popularity_leaderboard', { path: { id: uid } }));
}

function entry(value: unknown): PopularityQueryEntry {
  const row = record(value);

  return { rank: number(row.rank), uid: number(row.uid), name: text(row.name), popularity: number(row.popularity) };
}

export function parseBackendPopularity(value: unknown) {
  const data = record(value);

  if (typeof data.canUseFifthLayerFeature !== 'boolean' || !Array.isArray(data.items)) {
    throw new Error('人气榜接口资格或列表不完整');
  }
  if (!Array.isArray(data.nearby)) {
    throw new Error('人气榜接口缺少附近排名');
  }
  const list = data.items.map(entry);

  return {
    canUseFifthLayerFeature: data.canUseFifthLayerFeature,
    self: data.self === null ? null : entry(data.self),
    nearby: data.nearby.map(entry),
    realmName: data.realmName === null ? '未知' : text(data.realmName),
    list
  };
}

export function parseRobotPopularity(data: unknown) {
  const result = parseBackendPopularity(data);

  if (!result.canUseFifthLayerFeature) {
    throw new Error('人气排行成功响应缺少资格');
  }

  return result;
}

export function parseRobotPopularityPage(value: unknown, requested: number) {
  const data = record(value);
  const legacy = data.total === undefined ? parseRobotPopularity(value) : null;
  const full = legacy?.list.filter(row => row.rank <= 50).slice(0, 50);
  const total = full?.length ?? number(data.total);
  const page = Math.min(requested, Math.max(1, Math.ceil(total / 10)));
  const start = (page - 1) * 10;

  if (legacy && full) {
    return { total, page, self: legacy.self, items: full.slice(start, start + 10) };
  }
  const list = data.items;
  const rank = data.selfRank === undefined ? 0 : number(data.selfRank);

  if (total > 50 || rank > total || !Array.isArray(list) || list.length !== Math.min(10, total - start)) {
    throw new Error('人气榜分页数据不完整');
  }
  const items = list.map(entry);

  if (items.some((row, index) => row.rank !== start + index + 1)) {
    throw new Error('人气榜名次不连续');
  }

  return { total, page, self: rank ? { rank } : null, items };
}
