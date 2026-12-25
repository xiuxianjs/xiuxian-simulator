import { formatGameDate } from '@src/utils/gameTime';
import type { DailyFortuneResult } from '@src/api/bot/daily-fortune';

export function dailyFortuneLines(data: DailyFortuneResult): string[] {
  const story =
    data.mentalPills > data.qiPills
      ? '云游丹师赠你一份修行资粮，其中精力丹尤为丰厚。'
      : data.qiPills > data.mentalPills
        ? '云游丹师赠你一份修行资粮，其中元力丹尤为丰厚。'
        : data.mentalPills >= 3
          ? '你与群中道友结下一段善缘，寻得前人留下的丰厚资粮！'
          : '你与群中道友结下一段善缘，获赠一份修行资粮。';

  return [
    data.alreadyClaimed ? '今日机缘已领取，以下为当天结果，不会重复发奖。' : story,
    `精力丹 ×${data.mentalPills} · 元力丹 ×${data.qiPills}`,
    `灵石 ×${data.spiritStone} · 灵晶 ×${data.spiritCrystal}`,
    `${formatGameDate(data.date)} · 明日北京时间零点后可再来探寻。`
  ];
}
