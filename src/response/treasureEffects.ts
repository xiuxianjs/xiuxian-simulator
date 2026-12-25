import type { TreasureEffectNotice } from '@src/api/bot/treasure-effects';
import type { FormatMarkDown } from 'alemonjs';

/** Keep treasure prose and actual gains separate from the ordinary receipt. */
export function appendTreasureEffects(md: FormatMarkDown, notices?: TreasureEffectNotice[]): void {
  for (const notice of notices ?? []) {
    md.addNewline().addNewline().addText(notice.description);
    for (const benefit of notice.benefits) {
      md.addNewline().addBold(benefit);
    }
  }
}

export function treasureExperienceRateLines(notice: TreasureEffectNotice): string[] {
  return (notice.experienceBonusBP ?? []).map(bp => `「宝物」${notice.name}：基础修为 +${bp / 100}%`);
}

export function compactTreasureEffects(notices?: TreasureEffectNotice[]): string[] {
  return (notices ?? []).flatMap(notice => {
    const effects = notice.benefits.filter(benefit => !/^额外获得 修为×\d+$/.test(benefit)).map(benefit => benefit.replace(/^额外获得\s*/, ''));

    return [...treasureExperienceRateLines(notice), ...(effects.length ? [`「宝物」${notice.name}：${effects.join(' · ')}`] : [])];
  });
}

export function appendCompactTreasureEffects(md: FormatMarkDown, notices?: TreasureEffectNotice[]): void {
  for (const line of compactTreasureEffects(notices)) {
    md.addNewline().addText(line);
  }
}
