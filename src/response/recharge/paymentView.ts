import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { Format } from 'alemonjs';
import type { parseBackendNormalPaymentSettlement } from '@src/api/bot/sponsor-payment';

// 结算回执目前主要下发模板编号和数量；有真实名称才展示名称，绝不使用套餐预览冒充到账。
function receiptAssetLines(label: string, assets: unknown[]): string[] {
  const rows = assets.map(value => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {}));
  const validQuantity = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

  if (rows.every(row => typeof row.name === 'string' && row.name.trim() && validQuantity(row.quantity))) {
    return rows.map(row => `${String(row.name).trim()} ×${row.quantity}`);
  }
  if (rows.every(row => validQuantity(row.quantity))) {
    return [`${label} ×${rows.reduce((sum, row) => sum + Number(row.quantity), 0)}（${rows.length}种，详情见储物袋）`];
  }

  return [`${label} ×${rows.length}种`];
}

export const buildRechargeSuccessContent = (payResult?: Awaited<ReturnType<typeof parseBackendNormalPaymentSettlement>>) => {
  const successMd = Format.createMarkdown();

  if (!payResult) {
    successMd.addText('订单已完成，可查看到账奖励。');

    return successMd;
  }

  const packageMilk = payResult.packageRewards?.spiritMilk ?? 0;
  const bonusMilk = payResult.bonusSpiritMilk;
  const totalMilk = packageMilk + bonusMilk;
  const hasPackageRewards = Boolean(
    payResult.packageRewards &&
    (payResult.packageRewards.spiritMilk > 0 ||
      payResult.packageRewards.spiritStone > 0 ||
      payResult.packageRewards.spiritCrystal > 0 ||
      payResult.packageRewards.items.length > 0 ||
      payResult.packageRewards.equipments.length > 0 ||
      payResult.packageRewards.skills.length > 0)
  );
  const hasDetail =
    totalMilk > 0 ||
    hasPackageRewards ||
    Boolean(payResult.vipUpgrade) ||
    payResult.newcomerDayGranted !== null ||
    payResult.monthCardExtended ||
    payResult.seclusionPassActivated ||
    Boolean(payResult.spiritVein) ||
    Boolean(payResult.dailyTreasurePack) ||
    Boolean(payResult.periodicPack);
  const fishingPack = payResult.fishingPack;

  if (!hasDetail && !fishingPack) {
    successMd.addText('订单已完成，可查看到账奖励。');

    return successMd;
  }

  if (fishingPack) {
    successMd.addBold(fishingPack.name).addNewline();
    for (const rodId of fishingPack.rodIds) {
      successMd.addText(`原竿：${rodId}`).addNewline();
    }
    if (fishingPack.coinGrant > 0) {
      successMd.addText(`灵鳞钱 +${fishingPack.coinGrant}`).addNewline();
    }
    for (const item of fishingPack.items) {
      successMd.addBold(item.name).addText(` ×${item.quantity}`).addNewline();
    }
    successMd.addButton(markdownButtonLabel('查看钓具'), { data: '/垂钓 钓具 1', autoEnter: false }).addNewline();
  }

  if (totalMilk > 0) {
    successMd.addText(`道晶 +${totalMilk}`);

    if (bonusMilk > 0) {
      successMd.addText(`（套餐 ${packageMilk} + 首充双倍 ${bonusMilk}）`);
    }

    successMd.addNewline();
  }

  if (payResult.vipUpgrade) {
    successMd.addText(`VIP：${payResult.vipUpgrade.oldLevel} → ${payResult.vipUpgrade.newLevel}`);
    successMd.addNewline();
  }

  if (payResult.newcomerDayGranted) {
    successMd.addText(`新人返利第${payResult.newcomerDayGranted}天奖励已发放`);
    successMd.addNewline();
  }

  if (payResult.monthCardExtended) {
    successMd.addText('月卡已激活/续期').addNewline();
    successMd.addButton(markdownButtonLabel('月卡详情'), { data: commandText('我的权益 月卡'), autoEnter: false }).addNewline();
  }
  if (payResult.spiritVein) {
    successMd.addText(`本订单原始权益：延长 ${payResult.spiritVein.days}收益日，每日 ${payResult.spiritVein.dailyCrystal}灵晶`);
    successMd.addNewline();
    successMd.addText(`本订单权益期间：${payResult.spiritVein.startDate} 至 ${payResult.spiritVein.endDate}`);
    successMd.addNewline();
    successMd.addButton(markdownButtonLabel('租契详情'), { data: commandText('我的权益 灵脉租契'), autoEnter: false });
    successMd.addNewline();
  }
  if (payResult.dailyTreasurePack) {
    const pack = payResult.dailyTreasurePack;

    const name = ({ small: '每日1元礼包', medium: '每日6元礼包', large: '每日18元礼包', all: '每日全包' } as Record<string, string>)[pack.sku] ?? '每日礼包';

    successMd.addText(`${name} · ${pack.businessDate}`).addNewline();
    if (pack.treasureMaps) {
      successMd.addText(`藏宝图 +${pack.treasureMaps}`).addNewline();
    }
    if (pack.pillBoxes) {
      successMd.addText(`丹药自选礼盒 ×${pack.pillBoxes}`).addNewline();
    }
    for (const fragment of pack.fragments) {
      successMd.addText(`${fragment.name}碎片 ×${fragment.quantity}`).addNewline();
    }
    successMd.addButton(markdownButtonLabel('查看每日礼包'), { data: commandText('充值 日礼包'), autoEnter: false }).addNewline();
  }
  if (payResult.periodicPack) {
    const pack = payResult.periodicPack;
    const category = pack.period === 'weekly' ? '周礼包' : '月礼包';

    successMd.addText(`${category} · ${pack.periodStart} 期`).addNewline();
    if (pack.treasureMaps > 0) {
      successMd.addText(`藏宝图 +${pack.treasureMaps}`).addNewline();
    }
    for (const item of pack.items) {
      successMd.addText(`${item.name} ×${item.quantity}`).addNewline();
    }
    successMd.addButton(markdownButtonLabel(`查看${category}`), { data: commandText(`充值 ${category}`), autoEnter: false }).addNewline();
  }

  if (payResult.seclusionPassActivated) {
    successMd.addText('金手指已激活/续期').addNewline();
    successMd.addButton(markdownButtonLabel('金手指详情'), { data: commandText('我的权益 金手指'), autoEnter: false }).addNewline();
  }

  if (payResult.packageRewards) {
    const pr = payResult.packageRewards;

    if (pr.spiritStone > 0) {
      successMd.addText(`灵石 +${pr.spiritStone}`);
      successMd.addNewline();
    }

    if (pr.spiritCrystal > 0) {
      successMd.addText(`灵晶 +${pr.spiritCrystal}`);
      successMd.addNewline();
    }

    if (pr.items.length > 0) {
      for (const line of receiptAssetLines('物品', pr.items)) {
        successMd.addText(line).addNewline();
      }
    }

    if (pr.equipments.length > 0) {
      for (const line of receiptAssetLines('装备', pr.equipments)) {
        successMd.addText(line).addNewline();
      }
    }

    if (pr.skills.length > 0) {
      for (const line of receiptAssetLines('功法', pr.skills)) {
        successMd.addText(line).addNewline();
      }
    }
  }

  return successMd;
};
