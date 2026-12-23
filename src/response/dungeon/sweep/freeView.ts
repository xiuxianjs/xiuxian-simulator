import type { DungeonFreeSweep } from '@src/api/bot/dungeon-sweep';
import type { TreasureEffectNotice } from '@src/api/bot/treasure-effects';
import { displayCurrencyText } from '@src/constants/currency';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { settledExperienceEffectLines } from '@src/response/dungeon/experienceBonus';
import { treasureExperienceRateLines } from '@src/response/treasureEffects';
import type { BubbleSection } from '@src/response/presentation';
import { dungeonSweepView, spiritPetBatchAction } from './view';

function treasureRewardLines(notice: TreasureEffectNotice): string[] {
  const { name, benefits } = notice;
  const gains = new Map<string, bigint>();
  const other: string[] = [];

  for (const benefit of benefits) {
    const match = /^额外获得 ([^\r\n]+)×([1-9]\d*)$/.exec(benefit);

    if (match) {
      const [, reward, amount] = match;

      gains.set(reward, (gains.get(reward) ?? 0n) + BigInt(amount));
    } else {
      other.push(benefit);
    }
  }

  gains.delete('修为');

  const drops = [...gains].map(([reward, amount]) => `${reward}×${amount}`);

  return [
    ...treasureExperienceRateLines(notice),
    ...(drops.length ? [`掉落：${name} · ${drops.join('、')}`] : []),
    ...other.map(benefit => `说明：${name} · ${benefit}`)
  ];
}

export function freeSweepSections(data: DungeonFreeSweep): BubbleSection[] {
  const currencies = new Map<string, bigint>();

  for (const dungeon of data.sweptDungeons) {
    for (const reward of dungeon.currency) {
      const name = displayCurrencyText(reward.name);

      currencies.set(name, (currencies.get(name) ?? 0n) + BigInt(reward.amount));
    }
  }

  const rewards = [...currencies].map(([name, amount]) => `${name} +${amount}`);
  const sections: BubbleSection[] = [
    {
      lines: [
        `结果：${data.sweptDungeons.length} 个秘境 · 免费扫荡 ${data.totalTimes} 次`,
        `修为：${data.totalExp}`,
        ...(rewards.length ? [`奖励：${rewards.join(' · ')}`] : [])
      ]
    }
  ];

  for (const dungeon of data.sweptDungeons) {
    const item = dungeonSweepView(dungeon);
    const result = [`扫荡 ${item.times} 次`, item.totalCurrencyText.replaceAll(' | ', ' · ')];

    sections.push({
      title: item.dungeonName,
      lines: [
        `结果：${result.filter(Boolean).join(' · ')}`,
        ...(item.totalItemsText ? [`掉落：${item.totalItemsText}`] : []),
        ...(item.spiritPetBatch ? [`灵宠事件：本批命中 ${item.spiritPetBatch.count} 只 · 收取期限见事件页`] : []),
        `修为：${item.totalExp}`,
        ...settledExperienceEffectLines(item.experienceBonusText)
      ],
      actions: item.spiritPetBatch ? [spiritPetBatchAction(item.spiritPetBatch)] : undefined
    });
  }

  if (data.treasureEffects?.length) {
    sections.push({ title: '宝物加成', lines: data.treasureEffects.flatMap(treasureRewardLines) });
  }

  for (const item of data.skippedDungeons) {
    const recovery = withBusinessRecovery('dungeon.sweep', { title: '', heading: '', text: item.message, buttons: [], advice: [] });

    sections.push({
      title: item.dungeonName,
      suffix: ' · 未完成',
      lines: [`结果：${item.message}`, ...recovery.advice.map(tip => `说明：${tip.description}`)],
      actions: recovery.advice.map(tip => ({ label: tip.command, command: tip.command }))
    });
  }

  return sections;
}
