import type { LootboxListItem } from '@src/api/schemas/queries';

type GuiAction = { label: string; command: string };

/**
 * The server authorizes every open option. This adapter only turns the
 * returned request facts into commands understood by the chat platform.
 */
export function lootboxActions(lootbox: LootboxListItem): GuiAction[] {
  const selectionLabel =
    lootbox.selection && { pill: '自选丹药', resource: '自选资源', treasure: '自选宝物', soul_artifact: '自选本命物' }[lootbox.selection.kind];

  return lootbox.capabilities.flatMap(capability => {
    if (!capability.valid) {
      return [];
    }

    return capability.options
      .filter(option => lootbox.selection?.kind !== 'treasure' || (option.requestedCount === 1 && option.effectiveCount === 1))
      .map(option => ({
        label: selectionLabel
          ? option.effectiveCount === 1
            ? selectionLabel
            : selectionLabel + ' ×' + option.effectiveCount
          : option.effectiveCount === option.requestedCount
            ? `开启 x${option.effectiveCount}`
            : `开启 x${option.requestedCount}（本次 x${option.effectiveCount}）`,
        command: `/开启礼盒 ${lootbox.lootboxId} ${option.requestedCount}`
      }));
  });
}
