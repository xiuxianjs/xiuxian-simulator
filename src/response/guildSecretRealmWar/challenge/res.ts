import { formatGameTime } from '@src/utils/gameTime';
import { parseBackendSecretRealmChallenge } from '@src/api/bot/guild-secret-realm-war';
import { selects } from '@src/response/config';
import { onResponse } from 'alemonjs';
import { runWar, home, list } from '../warView';

export default onResponse(selects, e => {
  const match = (e.MessageText ?? '').trim().match(/^[!！/#＃]?(?:灵脉攻防战|秘境攻防)挑战\s+(\d+)\s+(\d+)\s*$/);

  if (!match) {
    return;
  }
  const realmNo = String(Number(match[1]));
  const positionNo = String(Number(match[2]));

  return runWar(
    e,
    'secret-realm.challenge',
    { realmNo, positionNo },
    value => {
      const r = parseBackendSecretRealmChallenge(value);

      if (String(r.realmNo) !== realmNo || String(r.positionNo) !== positionNo) {
        throw new Error('挑战回执与请求不匹配');
      }

      return r;
    },
    r => {
      const lines = [r.won ? '挑战胜利，已占领该位置。' : '挑战失败。', '灵脉 #' + r.realmNo + ' · ' + r.positionNo + '号位'];

      if (r.attacker && r.defender) {
        lines.push('攻方：' + r.attacker, '守方：' + r.defender);
      }
      if (r.rounds !== undefined) {
        lines.push('战斗回合：' + r.rounds);
      }
      if (r.playerDefense !== undefined) {
        lines.push(r.playerDefense ? '挑战玩家占领的阵位' : '挑战NPC，未消耗玩家挑战次数');
      }
      for (const pet of r.spiritPets ?? []) {
        lines.push('参战灵宠：' + (pet.side === 'A' ? '我方' : '对方') + ' ' + pet.position + ' 号位 ' + pet.name);
      }
      if (r.participationContribution > 0) {
        lines.push('本周首次有效占领：贡献 +' + r.participationContribution + '（已到账）');
      }
      if (r.participationCrystal) {
        lines.push('灵晶 +' + r.participationCrystal + '（已到账）');
      }
      if (r.frozenUntil) {
        lines.push('冻结至：' + formatGameTime(r.frozenUntil));
      }

      return {
        sections: [{ lines, actions: r.logId ? [{ label: '查看战报', command: '/查看战斗过程 ' + r.logId, autoEnter: false }] : [] }],
        footer: [{ ...list, label: '查看阵位', command: '/灵脉攻防战查看 ' + r.realmNo + ' 1' }, home]
      };
    }
  );
});
