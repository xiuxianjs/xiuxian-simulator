export const resource = { current: 10, cap: 100, regenIntervalMinutes: 5 };
export const access = Object.fromEntries(
  [
    'canUseSecondLayerFeature',
    'canUseFifthLayerFeature',
    'canUseSpar',
    'canUseMeridian',
    'canUseProfessionAndCave',
    'canUseSoulArtifact',
    'canUseSoulPath',
    'canAdvanceSoulArtifact',
    'canJoinAlchemyGuide',
    'canUseRobberyLikePvp',
    'canJoinMasterAsDisciple',
    'canAcceptDisciple'
  ].map(key => [key, true])
);
export const profile = {
  found: true,
  user: { id: 1, name: '测试道友', gender: 1, signature: '', experience: 10, qiValue: 10, mentalValue: 10, realmId: 1, createdAt: null, lastCheckInTime: null },
  realm: null,
  title: null,
  themeConfig: null,
  foundationPrefix: null,
  mental: resource,
  qi: resource,
  access,
  homeView: { realmName: '炼气', experienceText: '10', qiRecoverText: '恢复中', mentalRecoverText: '恢复中', isEarlyStarter: false },
  isNewcomer: false,
  canStoreGreenBottle: false,
  absenceDays: null,
  combatPower: 20
};
