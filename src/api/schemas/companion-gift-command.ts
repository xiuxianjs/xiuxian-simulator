import type { CompanionGiftOptionsQueryData, CompanionGiftTargetQueryData } from './companion-gift-preparation-query';
import type { CompanionGiftSettlement } from '../bot/companion-gift';

export interface CompanionGiftCommandInput {
  firstParam?: string;
  secondParam?: string;
  targetBid?: string;
  category?: string;
  view?: 'types';
  quantity?: number;
  page?: number;
  reference?: string;
}
export interface CompanionGiftCommandData {
  mode: 'TYPES' | 'INVALID' | 'OPTIONS' | 'TARGETS' | 'GIFT' | 'ASSET';
  asset?: AssetGiftView;
  targetId: number;
  giftName: string;
  options: CompanionGiftOptionsQueryData | null;
  targets: CompanionGiftTargetQueryData | null;
  mutation: CompanionGiftSettlement | null;
  queryError?: string;
  mutationError?: string;
}

export interface AssetGiftView {
  category: '装备' | '功法' | '本命物';
  targetId: number;
  targetName: string;
  items: { id: number; name: string; detail: string; blocked?: boolean }[];
  page?: number;
  pages?: number;
  reference?: string;
  done?: boolean;
}
