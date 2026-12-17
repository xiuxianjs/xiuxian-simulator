import type { MarketSpiritPet } from '@src/api/schemas/market-spirit-pet';
import { naturalTalentLine, spiritPetBloodlineFacts } from '../spiritPet/statPresentation';

export function marketRemainingTime(expiresAt: string) {
  const expires = Date.parse(expiresAt);

  if (!Number.isFinite(expires)) {
    return '时间未知';
  }
  const seconds = Math.max(0, Math.ceil((expires - Date.now()) / 1000));

  if (seconds >= 86400) {
    return `${Math.floor(seconds / 86400)} 天 ${Math.floor((seconds % 86400) / 3600)} 小时`;
  }
  if (seconds >= 3600) {
    return `${Math.floor(seconds / 3600)} 小时 ${Math.floor((seconds % 3600) / 60)} 分钟`;
  }
  if (seconds >= 60) {
    return `${Math.floor(seconds / 60)} 分钟 ${seconds % 60} 秒`;
  }

  return `${seconds} 秒`;
}

export function marketSpiritPetLines(pet: MarketSpiritPet, summary = false) {
  return [
    `境界：${pet.realmName ?? `境界 ${pet.realmLevel}`}${summary ? '' : ` · 修为 ${pet.cultivation}`}`,
    ...spiritPetBloodlineFacts(pet.bloodline, pet.bloodlineRefinement),
    ...(summary ? [] : [naturalTalentLine(pet.naturalTalent)]),
    ...(pet.coTalent ? [`共斗天赋：${pet.coTalent}`] : []),
    `剩余寿命：${marketRemainingTime(pet.expiresAt)}`
  ].filter(Boolean);
}
