import type { AssetGiftState } from '@src/api/schemas/queries';

export function giftStateLines(state?: AssetGiftState): string[] {
  if (state === 'bound') {
    return ['状态：受赠绑定 · 不可转赠或上架'];
  }

  return state === 'purchased' ? ['来源：道晶购入 · 赠送后绑定'] : [];
}
