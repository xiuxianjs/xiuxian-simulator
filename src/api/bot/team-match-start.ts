import { repeatPresentationHeaders } from './repeat-presentation';
import { requestBackend, writeContext } from './client';
import type { BackendRequestContext } from './context';

export type TeamMatchStart = { targetLabel: string };

export function parseBackendTeamMatchStart(value: unknown): TeamMatchStart {
  if (!value || typeof value !== 'object' || typeof (value as { targetLabel?: unknown }).targetLabel !== 'string') {
    throw new Error('进入匹配响应不完整');
  }

  return { targetLabel: (value as { targetLabel: string }).targetLabel };
}

export function parseTeamMatchStartView(value: unknown) {
  const result = parseBackendTeamMatchStart(value);
  const data = value as Record<string, unknown>;
  const optionalSeconds = (field: unknown) => {
    if (field === undefined) {
      return undefined;
    }
    if (!Number.isSafeInteger(field) || Number(field) < 0) {
      throw new Error('进入匹配响应不完整');
    }

    return Number(field);
  };
  const waitedSeconds = optionalSeconds(data.waitedSeconds);
  const timeoutSeconds = optionalSeconds(data.timeoutSeconds);

  if (!result.targetLabel.trim() || (data.strategy !== undefined && (typeof data.strategy !== 'string' || !data.strategy.trim())) || timeoutSeconds === 0) {
    throw new Error('进入匹配响应不完整');
  }

  return { ...result, waitedSeconds, timeoutSeconds, strategy: typeof data.strategy === 'string' ? data.strategy : undefined };
}
export async function startBackendMainlineMatch(
  bid: string | undefined,
  chapterNumber: number,
  stageNumber: number,
  request?: BackendRequestContext
): Promise<TeamMatchStart> {
  if (!bid) {
    throw new Error('操作缺少平台身份');
  }

  return parseBackendTeamMatchStart(
    await requestBackend(bid, 'post_teams_match', {
      headers: repeatPresentationHeaders('匹配主线'),
      body: { mode: 'mainline', chapterNumber, stageNumber },
      ...writeContext(request)
    })
  );
}

export async function startBackendDungeonMatch(bid: string | undefined, dungeonId: number, request?: BackendRequestContext): Promise<TeamMatchStart> {
  if (!bid) {
    throw new Error('操作缺少平台身份');
  }

  return parseBackendTeamMatchStart(
    await requestBackend(bid, 'post_teams_match', {
      headers: repeatPresentationHeaders('匹配秘境'),
      body: { mode: 'dungeon', targetId: dungeonId },
      ...writeContext(request)
    })
  );
}
