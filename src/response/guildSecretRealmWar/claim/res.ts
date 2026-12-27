import { parseBackendSecretRealmClaim } from '@src/api/bot/guild-secret-realm-war';
import { selects } from '@src/response/config';
import { onResponse } from 'alemonjs';
import { runWar, home, guild } from '../warView';

export default onResponse(selects, e => {
  if (!/^[!！/#＃]?(?:灵脉攻防战|秘境攻防)领取奖励\s*$/.test((e.MessageText ?? '').trim())) {
    return;
  }

  return runWar(e, 'secret-realm.claim', {}, parseBackendSecretRealmClaim, data => ({
    sections: [
      {
        lines: [
          '领取成功：灵晶' + data.spiritCrystal + ' ｜ 贡献' + data.contribution + ' ｜ 宗门声望' + data.reputation,
          '结算占领：' + data.ownedRealms + '座灵脉',
          ...(data.reputationAlreadyClaimed ? ['本期宗门声望已由其他成员领取。'] : [])
        ]
      }
    ],
    footer: [home, guild]
  }));
});
