import { formatGameDate } from '@src/utils/gameTime';
import { displayCurrencyText } from '@src/constants/currency';
import { parseDailyCheckIn, parseNewcomerCheckIn } from './daily-checkin';
import { parseCelestialCheckIn } from './celestial-checkin';

export function presentDailyCheckIn(result: ReturnType<typeof parseDailyCheckIn>) {
  const progress = result.progressText?.replace(/^本月累计\d+天\n/u, '');
  const rewards = result.issued.map(reward => `${displayCurrencyText(reward.name)} ×${reward.amount}`).join('、');

  const rewardText =
    result.dateIssued !== undefined && result.accumulatedIssued !== undefined
      ? `\n今日奖励：${result.dateIssued.map(r => `${displayCurrencyText(r.name)} ×${r.amount}`).join('、') || '暂无配置奖励'}${result.accumulatedIssued.length ? `\n🎁 累计奖励已到账：${result.accumulatedIssued.map(r => `${displayCurrencyText(r.name)} ×${r.amount}`).join('、')}` : ''}`
      : rewards
        ? `\n🎁 签到奖励：${rewards}`
        : '\n今日暂无配置奖励。';

  return {
    code: 'OK' as const,
    data: {
      ritualText: result.ritualText,
      message: `日常签到成功！\n本月累计签到：${result.accumulatedDays}天${rewardText}${progress ? `\n${progress}` : ''}${result.titleMessage ? `\n${result.titleMessage}` : ''}`
    }
  };
}
export function parseRobotDailyCheckIn(value: unknown) {
  const result = presentDailyCheckIn(parseDailyCheckIn(value));

  if (!value || typeof value !== 'object' || Array.isArray(value) || typeof (value as Record<string, unknown>).repeatSuffix !== 'string') {
    throw new Error('签到响应不完整');
  }
  const suffix = (value as { repeatSuffix: string }).repeatSuffix;

  if (suffix) {
    result.data.message += '\n\n' + suffix;
  }

  return result;
}

export function presentNewcomerCheckIn(result: ReturnType<typeof parseNewcomerCheckIn>) {
  const rewards = result.issued.map(reward => `${displayCurrencyText(reward.name)} ×${reward.amount}`).join('、');

  return {
    code: 'OK' as const,
    data: {
      ritualText: result.ritualText,
      message: `新人签到成功！\n累计签到：${result.accumulatedDays}天\n活动截止：${formatGameDate(result.expireDate)}${rewards ? `\n🎁 签到奖励：${rewards}` : ''}`
    }
  };
}
export function parseRobotNewcomerCheckIn(value: unknown) {
  const result = presentNewcomerCheckIn(parseNewcomerCheckIn(value));

  if (!value || typeof value !== 'object' || Array.isArray(value) || typeof (value as Record<string, unknown>).repeatSuffix !== 'string') {
    throw new Error('签到响应不完整');
  }
  const suffix = (value as { repeatSuffix: string }).repeatSuffix;

  if (suffix) {
    result.data.message += '\n\n' + suffix;
  }

  return result;
}

export function presentCelestialCheckIn(data: ReturnType<typeof parseCelestialCheckIn>) {
  const rewards = data.issued.map(item => `${displayCurrencyText(item.name)} ×${item.amount}`).join('\n');

  return {
    code: 'OK' as const,
    data: { ritualText: data.ritualText, message: `登仙台签到成功！\n签到时段：${data.signedSlots.join('、')}\n🎁 签到奖励：\n${rewards}` }
  };
}
export function parseRobotCelestialCheckIn(value: unknown) {
  const data = parseCelestialCheckIn(value);
  const result = presentCelestialCheckIn(data);

  if (!value || typeof value !== 'object' || Array.isArray(value) || typeof (value as Record<string, unknown>).repeatSuffix !== 'string') {
    throw new Error('签到响应不完整');
  }
  const { repeatSuffix, slotDetails } = value as { repeatSuffix: string; slotDetails?: unknown };

  if (slotDetails !== undefined) {
    const { signedSlots, issued } = data;

    if (!Array.isArray(slotDetails) || !signedSlots.length || slotDetails.length !== signedSlots.length || issued.length !== signedSlots.length) {
      throw new Error('登仙台时段回执不完整');
    }
    const lines = slotDetails.map((slot, index) => {
      if (!slot || typeof slot.window !== 'string' || !slot.window || !Number.isSafeInteger(slot.cap) || slot.cap < 0) {
        throw new Error('登仙台时段回执无效');
      }
      const reward = issued[index];
      const name = displayCurrencyText(reward.name);
      const cap = slot.cap ? ` · 上限${slot.cap}` : '';
      const amount = slot.cap && reward.amount === 0 ? `${name}已达上限，本次增加0` : `实际获得 ${name} ×${reward.amount}`;

      return `${signedSlots[index]} · ${slot.window}\n${amount}${cap}`;
    });

    result.data.message = ['登仙台签到成功！', ...lines].join('\n');
  }
  if (repeatSuffix) {
    result.data.message += '\n\n' + repeatSuffix;
  }

  return result;
}
