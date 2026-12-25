import type { PlayerProfileQueryData } from './player-profile-query';
import type { HomeNotificationQueryData } from './home-notification-query';
import type { PlayerPreferencesQueryData } from './player-preferences-query';
import type { GroupSubscriptionQueryData } from './group-subscription-query';
export const centerBalanceKeys = ['spiritStone', 'spiritsCrystal', 'spiritsMilk', 'signInCoin', 'towerScore', 'reputation', 'tongxin', 'greenBottle', 'fishingCoin'] as const;
export type CenterBalances = Partial<Record<(typeof centerBalanceKeys)[number], string>>;
export type CenterHighlights = {
  cultivationDays?: number;
  serverRank?: number;
  realmRank?: number;
  towerLayer?: number;
  achievements?: number;
  guildRole?: string;
  companion?: string;
  companionDays?: number;
};
export type HomeOverviewData = {
  centerHighlights?: CenterHighlights;
  centerBalances?: CenterBalances;
  spiritPetPortrait?: {
    species: string;
    bloodline: number;
    details?: { name: string; realm?: string; power?: number; enhancement?: number };
  };
  bodyTrainingRealm?: string;
  cultivationVitality?: { balance: number; cap: number; innAvailable?: boolean; nextPointAt?: string; recoverText?: string };
  presentationAccess?: { gateVersion: 1; features: Record<string, boolean> };
  guildId?: number;
  guildName?: string | null;
  profile: PlayerProfileQueryData;
  notifications: HomeNotificationQueryData;
  atmosphere: { text: string | null; kind: 'absence' | 'ambience' | 'none' } | null;
};
export type SettingsOverviewData = { preferences: PlayerPreferencesQueryData; subscription: GroupSubscriptionQueryData | null };
