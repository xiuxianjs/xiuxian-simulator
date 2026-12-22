import type { CenterBalances } from '@src/api/schemas/player-overview';
import type { MeHomeData } from '@src/response-apps/message/me/app';
import { section } from '@src/response/presentation';
import { formatFullNumber } from '@src/utils/formatHelper';
import { Format } from 'alemonjs';

const balances: [keyof CenterBalances, string][] = [
  ['spiritStone', '灵石'],
  ['spiritsCrystal', '灵晶'],
  ['spiritsMilk', '道晶'],
  ['towerScore', '塔分'],
  ['reputation', '声望'],
  ['signInCoin', '签到币'],
  ['fishingCoin', '灵鳞钱'],
  ['tongxin', '同心值'],
  ['greenBottle', '小绿瓶']
];

export function personalCenterContent(data: MeHomeData, isPrivate: boolean) {
  const { profile, actions, stats, centerBalances } = data;
  const md = Format.createMarkdown();
  const card = section({
    lines: [
      `道号：${profile.name}`,
      `称号：${profile.title}`,
      `签名：${profile.signature || '未设置'}`,
      `性别：${profile.genderText}`
    ],
    lineActions: [
      [{ label: '改名', command: '/改名 ', autoEnter: false }],
      actions.isEarlyStarter ? [] : [{ label: '改称号', command: '/我的称号' }],
      !actions.isEarlyStarter || isPrivate ? [{ label: '改签名', command: '/改签名 ', autoEnter: false }] : [],
      [{ label: '改性别', command: `/改性 ${profile.nextGenderText}`, autoEnter: false }]
    ]
  });

  card.addText('（消耗改性卡）');
  md.addBlockquote(card);

  const h = data.centerHighlights ?? {};
  const identity = profile.mid ? `MID：${profile.mid}` : `UID：${profile.uid}`;

  md.addBold('修行档案').addNewline();
  md.addText(`境界：${stats.realmName}`).addNewline();
  md.addText(`战力：${formatFullNumber(stats.combatPower)}`).addNewline();
  md.addText(`灵根：${stats.spiritRootTitle}`).addNewline();
  if (data.bodyTrainingRealm) {
    md.addText(`炼体：${data.bodyTrainingRealm}`).addNewline();
  }
  if (h.cultivationDays) {
    md.addText(`入道：${h.cultivationDays} 天`).addNewline();
  }

  md.addText(identity).addNewline();

  const honors = [
    h.serverRank && `本服战力：第 ${h.serverRank} 名`,
    h.realmRank && `同境战力：第 ${h.realmRank} 名`,
    h.towerLayer && `镇妖塔：最高 ${h.towerLayer} 层`,
    h.achievements && actions.canUseFifthLayerFeature && `成就：已达成 ${h.achievements} 项`
  ].filter((line): line is string => typeof line === 'string');

  if (honors.length) {
    md.addNewline().addBold('仙途荣誉').addNewline();
    for (const line of honors) {
      md.addText(line).addNewline();
    }
  }
  if (data.guildName || h.companion) {
    md.addNewline().addBold('仙缘关系').addNewline();
    if (data.guildName) {
      md.addText(`宗门：${data.guildName}${h.guildRole ? ' · ' + h.guildRole : ''}`).addNewline();
    }
    if (h.companion) {
      md.addText(`道侣：${h.companion}${h.companionDays ? ' · 结缘第 ' + h.companionDays + ' 天' : ''}`).addNewline();
    }
  }
  md.addNewline().addBold('个人财富');
  appendBalances(md, centerBalances, balances.slice(0, 3));

  return md;
}

export function assetContent(amounts: CenterBalances | undefined) {
  const md = Format.createMarkdown().addBold('货币与资源');

  appendBalances(md, amounts, balances);

  return md;
}

function appendBalances(md: ReturnType<typeof Format.createMarkdown>, amounts: CenterBalances | undefined, rows: typeof balances) {
  if (!amounts) {
    md.addNewline().addText('暂未获取余额，请稍后重新打开个人中心。');

    return;
  }
  for (const [key, label] of rows) {
    const amount = amounts[key];

    md.addNewline().addText(`${label}：${amount === undefined ? '暂不可用' : formatFullNumber(BigInt(amount))}`);
  }
}
