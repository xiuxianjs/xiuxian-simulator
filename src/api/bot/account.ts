import type { BackendRequestContext } from './context';
import { requestBackend, writeContext } from './client';
import type { Schemas } from '../schemas';
import { requireAccountResponse, validProfile, validPasswordResult, validRoleSwitch } from './account-validation';

export type BackendProfile = Schemas['AuthProfile'];
export type BackendPasswordResult = Extract<Schemas['RobotPassword'], { updated: true }>;
export type BackendRoleSwitchResult = { fromUid: number; fromName: string; toUid: number; toName: string; cacheCleared: boolean };

export async function switchBackendRole(bid: string, targetPlayerId: number, request: BackendRequestContext): Promise<BackendRoleSwitchResult> {
  const data = await requestBackend(bid, 'post_auth_roles_switch', { body: { targetPlayerId }, ...writeContext(request) });

  requireAccountResponse(validRoleSwitch(data), request);

  return data;
}

export async function getBackendSecurityProfile(bid: string, request?: BackendRequestContext): Promise<BackendProfile> {
  const data = await requestBackend(bid, 'get_auth_profile', { requestId: request?.requestId });

  requireAccountResponse(validProfile(data), request);

  return data;
}

export async function setBackendPassword(bid: string, uid: number, password: string, request: BackendRequestContext): Promise<BackendPasswordResult> {
  const data = await requestBackend(bid, 'put_players_id_auth_password', { path: { id: uid }, body: { password }, ...writeContext(request) });

  return parseBackendPasswordResult(data, request);
}

export function parseBackendPasswordResult(value: unknown, request?: BackendRequestContext): BackendPasswordResult {
  requireAccountResponse(validPasswordResult(value), request);

  return value as BackendPasswordResult;
}
export async function issueBackendLoginWindow(bid: string, uid: number, request: BackendRequestContext) {
  return parseBackendLoginWindow(
    await requestBackend(bid, 'post_players_id_auth_temporary_password', { path: { id: uid }, requestId: request.requestId }),
    uid,
    request
  );
}

export type BackendLoginWindow = { playerId: number; temporaryPassword: string; expiresAt: string; expiresIn: number };

export function parseBackendLoginWindow(value: unknown, uid: number, request?: BackendRequestContext, standalone = false): BackendLoginWindow {
  const data = value as BackendLoginWindow;

  requireAccountResponse(
    data !== null &&
      typeof data === 'object' &&
      data.playerId === uid &&
      typeof data.temporaryPassword === 'string' &&
      (standalone ? /^[A-Za-z0-9_-]{22}$/ : /^\d{8}$/).test(data.temporaryPassword) &&
      Number.isInteger(data.expiresIn) &&
      data.expiresIn > 0 &&
      typeof data.expiresAt === 'string' &&
      Number.isFinite(Date.parse(data.expiresAt)),
    request
  );

  return data;
}
