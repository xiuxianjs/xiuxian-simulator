import { ExposeError } from 'alemonjs';
import { parseFateReply } from '../api/bot/fate';
import { parseRobotGiftHub } from '../api/bot/gift-code-robot-query';
import { isWanhuafangEnabled } from '../utils/appConfig';
import { isPrivateEvent } from '../utils/privateEvent';
import { parseFateCommand } from '../utils/fateCommand';
import type { GameEvent } from '../types/event';
import { mutation, observation, replySchema } from './mutation';
import { checkReference, choice, passthrough, positiveId, reference } from './gameplay-contract';
import { boolean, fields, integer, object, text } from './schema';

function fate<I extends Record<string, unknown>>(description: string, input: ReturnType<typeof object>, command: (i: I) => string) {
  return mutation<I>(description, 'fate.command', input, replySchema, command, parseFateReply, i => {
    const parsed = parseFateCommand(command(i));

    if (!parsed) {
      throw new ExposeError('INVALID_INPUT', '请使用改命面板的选项与原引用');
    }

    return parsed;
  });
}

const fateInput = object({ category: choice('灵根', '修行', '生活', '战斗'), bag: boolean }, ['bag']);

type FateInput = { category: string; bag?: boolean };
const modes = new Map([
  ['首页', 'home'],
  ['调息', 'regulate'],
  ['勾栏', 'visit'],
  ['听曲', 'listen'],
  ['双修', 'dual'],
  ['记录', 'history']
]);
const flowerView = object(
  {
    state: text,
    side: text,
    reference: text,
    ...fields(integer, 'stake return profit available missing dailyLimit earned remaining maxStake minStake'),
    resetAt: text,
    expiresAt: text,
    replayed: boolean,
    clockBlocked: boolean,
    result: object({ side: text, face: integer, won: boolean, return: integer, net: integer, streak: integer, suspicion: boolean })
  },
  ['side', 'reference', 'stake', 'return', 'profit', 'missing', 'expiresAt', 'replayed', 'clockBlocked', 'result']
);

function flowerArgs(event: GameEvent, args: Record<string, unknown>) {
  if (!isWanhuafangEnabled() || !isPrivateEvent(event) || event.Target?.scope === 'group') {
    throw new ExposeError('FORBIDDEN', '万花坊须已开放且仅限私聊');
  }

  return args;
}

const flowerRef = (action: 'confirm' | 'cancel' | 'result', verb: string) => mutation<{ reference: string }>(
    '万花坊' + verb + '，仅限已开放的私聊。确认会扣除原报价灵石，须先获得玩家明确同意。结果不明时查原局。',
    'wanhuafang.command',
    object({ reference }),
    flowerView,
    i => `/万花坊 ${verb} ${i.reference}`,
    passthrough,
    (i, e) => flowerArgs(e, { action, reference: i.reference }),
    i => checkReference(i.reference, 'wh')
  );

export const dailyLifeActions = {
  get_gift_code_hub: observation('查看兑换码入口，不提交兑换码。', 'gift-codes.hub', object({}), object({ outcome: text }), () => '/兑换码', parseRobotGiftHub),
  get_fate_odds: fate<FateInput>('查看灵根或天赋改命概率。', fateInput, i => '/改命 概率 ' + i.category + (i.bag ? ' 背包' : '')),
  preview_fate: fate<FateInput>('预览灵根或天赋改命，展示消耗及原确认选项。', fateInput, i => '/改命 ' + i.category + (i.bag ? ' 背包' : '')),
  get_fate_targets: fate<{ category: string }>('查询可指定的天赋目标。', object({ category: choice('修行', '生活', '战斗') }), i => '/改命 指定 ' + i.category),
  preview_fate_target: fate<{ category: string; target: string }>(
    '预览指定天赋，使用列表原编号。',
    object({ category: choice('修行', '生活', '战斗'), target: { type: 'string', minLength: 2, maxLength: 20 } }),
    i => `/改命 指定 ${i.category} ${i.target}`
  ),
  resume_fate: fate<{ category: string }>('恢复灵根或天赋待选结果。', object({ category: choice('灵根', '天赋') }), i => '/改命 继续 ' + i.category),
  confirm_fate: fate<{ decision: string; reference: string }>(
    '按玩家明确选择及原引用确认改命、接受新结果或保留旧结果，不代选。',
    object({ decision: choice('确认', '接受', '保留'), reference }),
    i => `/改命 ${i.decision} ${i.reference}`
  ),
  vitality_activity: mutation<{ activity: string }>(
    '怡红院首页、调息、勾栏、听曲、双修或记录。按玩家指定活动执行，返回确认时展示原报价。',
    'vitality.command',
    object({ activity: choice(...modes.keys()) }),
    replySchema,
    i => '/怡红院' + (i.activity === '首页' ? '' : ' ' + i.activity),
    passthrough,
    i => ({ mode: modes.get(i.activity) })
  ),
  confirm_vitality: mutation<{ decision: string; reference: string }>(
    '按玩家明确选择和原引用确认怡红院活动或查看残谱。',
    'vitality.command',
    object({ decision: choice('确认', '残谱'), reference }),
    replySchema,
    i => `/怡红院 ${i.decision} ${i.reference}`,
    passthrough,
    i => ({ mode: i.decision === '确认' ? 'confirm' : 'verse', reference: i.reference }),
    i => checkReference(i.reference, 'cv')
  ),
  get_wanhuafang: observation<{ recent?: boolean }>(
    '私聊查询已开放的万花坊或最近结果。',
    'wanhuafang.command',
    object({ recent: boolean }, ['recent']),
    flowerView,
    i => (i.recent ? '/万花坊 最近结果' : '/万花坊'),
    passthrough,
    (i, e) => flowerArgs(e, { action: i.recent ? 'recent' : 'home' })
  ),
  preview_wanhuafang: mutation<{ side: string; amount: number }>(
    '仅预览玩家明确指定的万花坊方向和灵石数量，不代选。',
    'wanhuafang.command',
    object({ side: choice('大', '小'), amount: positiveId }),
    flowerView,
    i => `/万花坊 押${i.side} ${i.amount}`,
    passthrough,
    (i, e) => flowerArgs(e, { action: 'preview', side: i.side, amount: String(i.amount) })
  ),
  confirm_wanhuafang: flowerRef('confirm', '确认'),
  cancel_wanhuafang: flowerRef('cancel', '取消'),
  get_wanhuafang_result: flowerRef('result', '结果')
};
