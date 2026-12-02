import { repeatPresentationHeaders } from './repeat-presentation';
import { requestBackend, writeContext } from './client';
import type { BackendRequestContext } from './context';
import type { PlayerProfileActionResult, PlayerRenamePreview, PlayerRenameReceipt } from '../schemas/player-profile-action';

export type PlayerProfileAction = PlayerProfileActionResult['action'];

export const playerRenameReferencePattern = /^r1_[a-z0-9]{1,13}_rn_[a-z0-9]{1,13}_[a-f0-9]{24}$/;

export async function executeBackendPlayerProfileAction(
  bid: string | undefined,
  uid: number,
  action: PlayerProfileAction,
  value: string,
  request?: BackendRequestContext
): Promise<PlayerProfileActionResult | PlayerRenamePreview> {
  if (!bid) {
    throw new Error('操作缺少平台身份');
  }
  const context = writeContext(request);
  const data = await requestBackend(bid, 'post_players_id_profile_actions', {
    headers: repeatPresentationHeaders(action === 'rename' ? '改名' : action === 'gender' ? '改性' : '改签名'),
    path: { id: uid },
    body: { action: action === 'rename' ? 'rename-preview' : action, value },
    ...context
  });

  return action === 'rename' ? parsePlayerRenamePreview(data) : validateBackendPlayerProfileAction(data, action);
}

export function parsePlayerRenamePreview(data: unknown): PlayerRenamePreview {
  const preview = data as Partial<PlayerRenamePreview> | null;

  if (
    !preview ||
    typeof preview.currentName !== 'string' ||
    typeof preview.newName !== 'string' ||
    !/^[\u4e00-\u9fa5A-Za-z0-9]{1,8}$/.test(preview.newName) ||
    typeof preview.cardName !== 'string' ||
    typeof preview.cardQuantity !== 'number' ||
    !Number.isSafeInteger(preview.cardQuantity) ||
    preview.cardQuantity < 1 ||
    typeof preview.expiresAt !== 'string' ||
    !Number.isFinite(Date.parse(preview.expiresAt)) ||
    typeof preview.validForMinutes !== 'number' ||
    !Number.isSafeInteger(preview.validForMinutes) ||
    preview.validForMinutes < 1 ||
    typeof preview.confirmationRef !== 'string' ||
    !playerRenameReferencePattern.test(preview.confirmationRef)
  ) {
    throw new Error('角色改名预览不完整');
  }

  return preview as PlayerRenamePreview;
}

export function parsePlayerRenameReceipt(data: unknown): PlayerRenameReceipt {
  const result = validateBackendPlayerProfileAction(data, 'rename');
  const { outcome } = data as { outcome?: unknown };

  if (outcome !== 'renamed' && outcome !== 'cancelled') {
    throw new Error('角色改名回执不完整');
  }

  return { ...result, action: 'rename', outcome };
}

export function validateBackendPlayerProfileAction(data: unknown, action: PlayerProfileAction): PlayerProfileActionResult {
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    !('action' in data) ||
    data.action !== action ||
    !('value' in data) ||
    typeof data.value !== 'string' ||
    !('cleared' in data) ||
    typeof data.cleared !== 'boolean'
  ) {
    throw new Error('角色资料动作响应不完整');
  }

  return { action, value: data.value, cleared: data.cleared };
}
