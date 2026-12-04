export const PROP_BAG_GROUPS = [
  ['bag-fishing', '垂钓用品'],
  ['bag-formation', '洞府阵盘'],
  ['bag-skill-growth', '功法养成'],
  ['bag-identity', '身份变更'],
  ['bag-other', '其他']
] as const;

export const MATERIAL_BAG_GROUPS = [
  ['bag-farm', '灵田材料'],
  ['bag-breakthrough', '境界突破'],
  ['bag-soul-path', '道途材料'],
  ['bag-soul-artifact', '本命物材料'],
  ['bag-forge', '炼器与强化']
] as const;

export const BAG_GROUP_LOCK_TOKENS = [
  ...PROP_BAG_GROUPS.map(([, label]) => `道具-${label}` as const),
  ...MATERIAL_BAG_GROUPS.map(([, label]) => `材料-${label}` as const)
];

export function inventoryBagGroup(category: 'prop' | 'material', value: string | undefined) {
  return (category === 'prop' ? PROP_BAG_GROUPS : MATERIAL_BAG_GROUPS).find(([code, label]) => value === code || value === label);
}
