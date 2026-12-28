import { quantityText, rewardTierLine } from '@src/response/presentation/format';

export function chestLine(chest: { claimed: boolean; unlocked: boolean; requiredStars: number; reward: number }) {
  return rewardTierLine(chest.claimed ? 'claimed' : chest.unlocked ? 'claimable' : 'locked', `${chest.requiredStars}星`, quantityText('灵晶', chest.reward));
}
