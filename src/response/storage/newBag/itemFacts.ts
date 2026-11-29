import type { BackendInventoryPage } from '@src/api';

type InventoryItem = BackendInventoryPage['items'][number];

/**
 * 储物袋「道具」「材料」共用的物品事实行。
 *
 * 服务端的 `quantity` 是可用数量：珍宝楼上架会把数量从 `quantity` 扣到 0，
 * 并记到 `listedQuantity`。只渲染 `quantity` 会让「全部上架」的物品显示成
 * `数量：×0`，玩家会以为物品丢失。上架中时必须同时展示两者。
 *
 * `listedQuantity === 0` 时保持原有文案不变（不新增任何字符）。
 */
export function inventoryItemFactLine(item: InventoryItem): string {
  const facts = [`数量：×${item.quantity}`];

  if (item.listedQuantity > 0) {
    facts.push(`上架中：×${item.listedQuantity}`);
  }

  facts.push(`品级：${item.grade?.name ?? '未知'}`, `境界：${item.realm?.name ?? '未知'}`);

  return facts.join(' · ');
}
