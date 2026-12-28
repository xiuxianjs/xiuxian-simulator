import type { Schemas } from '../schemas';
import type { BackendRequestContext } from './context';
import { requestBackend } from './client';

export type BackendInventoryPage = Schemas['BotInventoryPage'];

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const integer = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value);
const identifier = (value: unknown): value is number => integer(value) && value >= 0;
const gradeReference = (value: unknown): boolean => value === null || (record(value) && identifier(value.id) && typeof value.name === 'string' && identifier(value.realmId));
const realmReference = (value: unknown): boolean => value === null || (record(value) && identifier(value.id) && typeof value.name === 'string' && integer(value.level));
const inventoryCapability = (value: unknown): boolean => record(value) &&
  typeof value.kind === 'string' &&
  (value.recipeId === undefined ? value.kind !== 'viewRecipe' : identifier(value.recipeId) && value.recipeId > 0);

/** Reject incomplete data contracts instead of supplementing them from Node models. */
export async function getBackendInventory(
  bid: string,
  uid: number,
  query: { category: 'prop' | 'material'; subtype?: string; page: number },
  request?: BackendRequestContext & { signal?: AbortSignal }
): Promise<BackendInventoryPage> {
  const data = await requestBackend(bid, 'get_players_id_inventory', {
    path: { id: uid },
    query: { ...query, view: 'bag' },
    requestId: request?.requestId,
    signal: request?.signal
  });

  return parseBackendInventory(data);
}

export function parseBackendInventory(value: unknown): BackendInventoryPage {
  if (
    !record(value) ||
    typeof value.activeSubcategory !== 'string' ||
    !record(value.pagination) ||
    !Array.isArray(value.items) ||
    !Array.isArray(value.capabilities) ||
    !integer(value.playerStageLevel) ||
    ![value.pagination.page, value.pagination.pageSize, value.pagination.total, value.pagination.totalPages].every(identifier) ||
    Number(value.pagination.page) < 1 ||
    Number(value.pagination.pageSize) < 1 ||
    !value.capabilities.every(inventoryCapability) ||
    !value.items.every(
      item => record(item) &&
        identifier(item.id) &&
        identifier(item.userItemId) &&
        identifier(item.itemId) &&
        typeof item.name === 'string' &&
        typeof item.type === 'string' &&
        (item.subtype === null || typeof item.subtype === 'string') &&
        integer(item.quantity) &&
        integer(item.listedQuantity) &&
        integer(item.stackMax) &&
        integer(item.permission) &&
        typeof item.isStackable === 'boolean' &&
        (integer(item.isLocked) || typeof item.isLocked === 'boolean') &&
        gradeReference(item.grade) &&
        realmReference(item.realm) &&
        Object.hasOwn(item, 'effect') &&
        (item.bagSection === undefined || typeof item.bagSection === 'string') &&
        Array.isArray(item.capabilities) &&
        item.capabilities.every(inventoryCapability)
    )
  ) {
    throw new Error('背包接口返回不完整，请更新服务端后重试');
  }

  return value as BackendInventoryPage;
}

export function parseRobotStorageBag(value: unknown) {
  const remote = parseBackendInventory(value);

  return {
    activeSubcategory: remote.activeSubcategory,
    page: remote.pagination.page,
    total: remote.pagination.total,
    pageSize: remote.pagination.pageSize,
    items: remote.items,
    capabilities: remote.capabilities
  };
}

export function parseRobotStorageMenu(value: unknown): { message: string } {
  if (!record(value) || typeof value.message !== 'string') {
    throw new Error('储物袋菜单响应不完整');
  }

  return { message: value.message };
}

export type StoragePageItem = Pick<BackendInventoryPage['items'][number],
  'id' | 'name' | 'type' | 'quantity' | 'listedQuantity' | 'isLocked' | 'bagSection' | 'capabilities' | 'effect'
> & {
  itemId?: number;
  grade: { name: string } | null;
  realm: { name: string } | null;
};

export function parseRobotStoragePage(value: unknown) {
  if (!record(value) || value.projection !== 'bubble') {
    return parseRobotStorageBag(value);
  }

  if (
    typeof value.activeSubcategory !== 'string' ||
    !integer(value.page) || value.page < 1 ||
    !integer(value.pageSize) || value.pageSize < 1 ||
    !identifier(value.total) ||
    !Array.isArray(value.capabilities) || !value.capabilities.every(inventoryCapability) ||
    !Array.isArray(value.items)
  ) {
    throw new Error('背包接口返回不完整，请更新服务端后重试');
  }
  const items = value.items.map((row: unknown): StoragePageItem => {
    if (
      !record(row) || !identifier(row.id) ||
      typeof row.name !== 'string' || typeof row.type !== 'string' ||
      !integer(row.quantity) || !integer(row.listedQuantity) || !integer(row.isLocked) ||
      (row.gradeName !== null && typeof row.gradeName !== 'string') ||
      (row.realmName !== null && typeof row.realmName !== 'string') ||
      (row.bagSection !== undefined && typeof row.bagSection !== 'string') ||
      (row.blueprint !== undefined && typeof row.blueprint !== 'boolean') ||
      (row.itemId !== undefined && !identifier(row.itemId)) ||
      !Array.isArray(row.capabilities) || !row.capabilities.every(inventoryCapability) ||
      (row.itemId === undefined && row.capabilities.some(c => c.kind === 'activateFormation'))
    ) {
      throw new Error('背包物品返回不完整，请更新服务端后重试');
    }

    return {
      id: row.id, itemId: row.itemId, name: row.name, type: row.type,
      quantity: row.quantity, listedQuantity: row.listedQuantity, isLocked: row.isLocked,
      grade: row.gradeName === null ? null : { name: row.gradeName },
      realm: row.realmName === null ? null : { name: row.realmName },
      bagSection: row.bagSection, capabilities: row.capabilities,
      effect: row.blueprint ? { effectType: 'forge_blueprint' } : null
    };
  });

  return {
    activeSubcategory: value.activeSubcategory,
    page: value.page,
    total: value.total,
    pageSize: value.pageSize,
    items,
    capabilities: value.capabilities
  };
}
