import type { EquipmentBagData } from '@src/api';

type Equipment = EquipmentBagData['items'][number];

// Re-read the selected page before exposing destructive actions. A row that
// moved off the page must never fall back to a same-name or same-template item.
export function selectedInstance<T extends Pick<Equipment, 'id'>>(items: T[], text: string) {
  const match = /\s详情\s+([1-9]\d*)\s*$/.exec(text);
  return match ? (items.find(item => String(item.id) === match[1]) ?? null) : undefined;
}
