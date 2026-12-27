import type { GuildBattleTrainingState, GuildBattleTrainingLine, GuildBattleTrainingUpgradeResult } from '@src/api/schemas/guild-battle-training';
import type { BubbleSection } from '@src/response/presentation';

export const home = { label: '返回宗门', command: '/我的宗门' };
export const back = { label: '返回战备', command: '/宗门战备' };
const daily = { label: '查看宗门日常', command: '/宗门日常' };

function trainingLine(line: GuildBattleTrainingLine, team: boolean, allowed: boolean): BubbleSection {
  const lines = [line.name + '：' + line.level + '/' + line.maxLevel + '级', '效果：' + line.effectText];
  const cost = team ? line.nextCostPrestige !== null && line.nextCostSpiritStone !== null : line.nextCostContribution !== null;

  if (!cost) {
    lines.push('状态：已达当前宗门等级上限');

    return { lines };
  }
  const shortage = team
    ? [...(line.missingPrestige ? ['声望' + line.missingPrestige] : []), ...(line.missingSpiritStone ? ['灵石' + line.missingSpiritStone] : [])]
    : line.missingContribution
      ? ['贡献点' + line.missingContribution]
      : [];

  if (line.nextEffectText) {
    lines.push('升级后：' + line.nextEffectText);
  }
  lines.push('下一级消耗：' + (team ? '声望' + line.nextCostPrestige + '、灵石' + line.nextCostSpiritStone : '贡献点' + line.nextCostContribution));
  if (shortage.length) {
    lines.push('还差：' + shortage.join('、'));
  }
  const branch = team ? '团队' : '个人';

  return { lines, actions: allowed && !shortage.length ? [{ label: '升级' + branch + line.key, command: '/宗门战备 ' + branch + ' ' + line.key }] : [] };
}

export function overview(data: GuildBattleTrainingState) {
  const sections: BubbleSection[] = [
    {
      lines: [
        '宗门：' + data.guildName + ' · ' + data.guildLevel + '级',
        '个人贡献点：' + data.contributionPoints,
        '宗门声望：' + data.prestige + ' ｜ 宗门灵石：' + data.spiritStone
      ]
    }
  ];

  if (!data.unlocked) {
    sections.push({ lines: ['状态：尚未开放', '宗门达到2级后，方可开启团队战阵与个人战备。'] });

    return { sections, footer: [home] };
  }
  sections.push(
    { plain: true, lines: ['生效范围：宗门主线、灵脉攻防战。', '费用已计入可用的宗门周奖减免，点击升级即扣费。'] },
    {
      plain: true,
      lines: [{ bold: '团队战阵 · 上限' + data.teamMaxLevel + '级' }, data.canUpgradeTeam ? '消耗宗门声望和灵石' : '仅副宗主及以上可升级团队战阵']
    },
    ...data.team.map(line => trainingLine(line, true, data.canUpgradeTeam)),
    { plain: true, lines: [{ bold: '个人战备 · 上限' + data.personalMaxLevel + '级' }, '消耗个人贡献点'] },
    ...data.personal.map(line => trainingLine(line, false, true))
  );
  const actions = [
    { label: '宗门主线', command: '/宗门主线' },
    { label: '灵脉攻防战', command: '/灵脉攻防战' }
  ];

  if (data.personal.some(line => line.missingContribution)) {
    actions.push(daily);
  }

  return { sections, footer: [actions, [home]] };
}

export function upgraded(data: GuildBattleTrainingUpgradeResult) {
  const lines = ['升级成功：' + data.name + '提升至' + data.newLevel + '级', '当前效果：' + data.effectText, '本次消耗：' + data.costText];

  if (data.contributionPoints !== null) {
    lines.push('剩余贡献点：' + data.contributionPoints);
  }
  if (data.prestige !== null && data.spiritStone !== null) {
    lines.push('宗门资源：声望' + data.prestige + ' ｜ 灵石' + data.spiritStone);
  }

  return { sections: [{ lines }], footer: [back, home] };
}
