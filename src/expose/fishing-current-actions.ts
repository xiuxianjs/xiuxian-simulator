import { ExposeError } from 'alemonjs';
import { fishingChums, parseFishingView, validFishingDate } from '../api/bot/fishing';
import { fishingViewSchema } from './fishing-actions';
import { choice } from './gameplay-contract';
import { mutation, observation } from './mutation';
import { object } from './schema';

const decode = (data: unknown, _input: unknown, uid: number) => parseFishingView(data, uid);
const hours = { type: 'integer' as const, minimum: 1, maximum: 12 };
const empty = object({});

type Chum = keyof typeof fishingChums;

export const fishingCurrentActions = {
  start_current_fishing: mutation<{ hours?: number }>(
    '玩家明确要求使用当前偏好直接开钓时执行，可能预留饵窝。若返回补购预览须展示原费用后单独确认。',
    'fishing.start-current',
    object({ hours }, ['hours']),
    fishingViewSchema,
    i => '/垂钓 开钓' + (i.hours ? ' ' + i.hours : ''),
    decode,
    i => ({ ...i, kind: 'start-current' })
  ),
  stop_current_fishing: mutation(
    '玩家明确要求收竿时结束当前垂钓，按实际回执核对渔获。',
    'fishing.stop-current',
    empty,
    fishingViewSchema,
    () => '/垂钓 收竿',
    decode,
    () => ({ kind: 'stop-current' })
  ),
  use_current_fishing_net: mutation(
    '仅在玩家明确要求使用捕灵网时按当前水域执行。',
    'fishing.use-net-current',
    empty,
    fishingViewSchema,
    () => '/垂钓 捕灵网',
    decode
  ),
  get_fishing_daily_supply: observation(
    '查询垂钓每日补给及当日可选窝料，不代选。',
    'fishing.daily-supply',
    empty,
    fishingViewSchema,
    () => '/垂钓 每日补给',
    decode
  ),
  claim_fishing_daily_supply: mutation<{ name: Chum; date: string }>(
    '用原补给日期和玩家明确选择的窝料领取。',
    'fishing.daily-supply',
    object({ name: choice(...Object.keys(fishingChums)), date: { type: 'string', minLength: 10, maxLength: 10 } }),
    fishingViewSchema,
    i => `/垂钓 每日补给 领取 ${i.name} ${i.date}`,
    decode,
    i => ({ chumType: fishingChums[i.name], date: i.date }),
    i => {
      if (!validFishingDate(i.date)) {
        throw new ExposeError('INVALID_INPUT', '请使用原每日补给日期');
      }
    }
  ),
  renew_fishing_session: mutation<{ sessionId: string; hours?: number }>(
    '玩家明确指定继续垂钓时，沿用原会话配置续钓。',
    'fishing.renew-current',
    object({ sessionId: { type: 'string', minLength: 35, maxLength: 35 }, hours }, ['hours']),
    fishingViewSchema,
    i => `/垂钓 继续垂钓 ${i.sessionId}${i.hours ? ' ' + i.hours : ''}`,
    decode,
    i => i,
    i => {
      if (!/^fs_[0-9a-f]{32}$/.test(i.sessionId)) {
        throw new ExposeError('INVALID_INPUT', '请使用原垂钓会话编号');
      }
    }
  ),
  switch_fishing_rod: mutation<{ rodId: string }>(
    '切换玩家指定的原鱼竿。',
    'fishing.configure',
    object({ rodId: { type: 'string', minLength: 1, maxLength: 64 } }),
    fishingViewSchema,
    i => '/垂钓 换竿 ' + i.rodId,
    decode,
    i => ({ ...i, kind: 'rod-switch' }),
    i => {
      if (!/^[A-Za-z0-9_.:-]{1,64}$/.test(i.rodId)) {
        throw new ExposeError('INVALID_INPUT', '请使用原竿编号');
      }
    }
  )
};
