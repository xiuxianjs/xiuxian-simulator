import { ExposeError } from 'alemonjs';
import { mutation, observation } from './mutation';
import { boolean, fields, integer, list, number, object, text } from './schema';
import { checkReference, choice, passthrough, positiveId, reference } from './gameplay-contract';

const stats = object(fields(text, 'hp physicalDefense magicDefense'));
const line = object({ itemId: integer, name: text, quantity: integer, unitPower: text });
const receiptFields = {
  ...fields(
    text,
    'action message before after cost gain applied overflow refund progressLost progressUnit curveVersion baseProgress fromStageLabel toStageLabel'
  ),
  ...fields(integer, 'stageId targetStageId sessionId multiplier'),
  promotionSuccessRate: number,
  nextPromotionSuccessRate: number,
  majorPromotion: boolean,
  promotionFailed: boolean,
  statsBefore: stats,
  statsAfter: stats,
  items: list(line)
};
const extras = Object.keys(receiptFields).filter(k => !['action', 'message'].includes(k));
const receipt = object({ ...receiptFields, settlement: object(receiptFields, extras) }, [...extras, 'settlement']);
const quote = object({ ...receiptFields, confirmationRef: reference }, extras);
const overview = object(
  {
    unlocked: boolean,
    hint: text,
    ...fields(text, 'realmName stageName stageDetailName stageAction power progress overflow nextStartAt nextRealmName nextStageName requiredCultivation'),
    ...fields(integer, 'stageId revision overflowSessionId'),
    limit: number,
    capacity: number,
    ...fields(boolean, 'full terminal canBreak actionsPaused realmReached'),
    promotionSuccessRate: number,
    attributes: stats,
    tiers: list(object({ multiplier: integer, cost: text, base: text, allowed: boolean })),
    materials: list(object({ itemId: integer, name: text, required: integer, available: integer })),
    ingredients: list(object({ itemId: integer, name: text, available: integer, power: text, reserved: integer, held: integer }, ['held'])),
    lastReceipt: receipt,
    lastSettlement: receipt
  },
  [
    'stageDetailName',
    'nextStartAt',
    'nextRealmName',
    'nextStageName',
    'requiredCultivation',
    'promotionSuccessRate',
    'overflowSessionId',
    'tiers',
    'materials',
    'ingredients',
    'lastReceipt',
    'lastSettlement'
  ]
);

export const bodyTrainingActions = {
  get_body_training: observation(
    '我的炼体，查询百脉淬身的身况、档位、药力、关材和最近结算。',
    'bodyTraining.overview',
    object({}),
    overview,
    () => '/我的炼体',
    passthrough
  ),
  get_body_training_history: observation<{ before?: number }>(
    '炼体账本，下一页沿用 nextBefore。',
    'bodyTraining.history',
    object({ before: positiveId }, ['before']),
    object({ entries: list(object({ id: integer, at: text, receipt })), nextBefore: integer }, ['nextBefore']),
    i => '/百脉淬身 账本' + (i.before ? ' ' + i.before : ''),
    passthrough
  ),
  preview_body_training_start: mutation<{ stageId: number; multiplier: string }>(
    '预览百脉淬身开始，按玩家所选档位返回消耗及收益。',
    'bodyTraining.preview',
    object({ stageId: positiveId, multiplier: choice('1', '2', '4', '8', '16') }),
    quote,
    i => `/百脉淬身 开始 ${i.stageId} ${i.multiplier}`,
    passthrough,
    i => ({ action: 'start', stageId: i.stageId, multiplier: Number(i.multiplier) })
  ),
  preview_body_training_breakthrough: mutation<{ stageId: number }>(
    '预览炼体突破或晋级，展示成功率与消耗。',
    'bodyTraining.preview',
    object({ stageId: positiveId }),
    quote,
    i => `/百脉淬身 突破 ${i.stageId}`,
    passthrough,
    i => ({ action: 'breakthrough', stageId: i.stageId })
  ),
  preview_body_training_materials: mutation<{ action: string; itemId: number; quantity: number }>(
    '预览炼体材料转化或留药，留药数量为零表示取消保留。',
    'bodyTraining.preview',
    object({
      action: choice('convert', 'reserve'),
      itemId: positiveId,
      quantity: { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER }
    }),
    quote,
    i => `/百脉淬身 ${i.action === 'convert' ? '转化' : '留药'} ${i.itemId} ${i.quantity}`,
    passthrough,
    i => ({ action: i.action, items: [{ itemId: i.itemId, quantity: i.quantity }] }),
    i => {
      if (i.action === 'convert' && !i.quantity) {
        throw new ExposeError('INVALID_INPUT', '转化数量至少为 1');
      }
    }
  ),
  confirm_body_training: mutation<{ confirmationRef: string }>(
    '展示原炼体报价并取得玩家确认后执行，按回执核对实际结果。',
    'bodyTraining.action',
    object({ confirmationRef: reference }),
    receipt,
    i => '/百脉淬身 确认 ' + i.confirmationRef,
    passthrough,
    i => i,
    i => checkReference(i.confirmationRef, 'bt')
  )
};
