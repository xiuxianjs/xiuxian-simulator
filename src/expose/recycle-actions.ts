import { parseRecycle } from '../response/recycle/contract';
import { mutation, observation } from './mutation';
import { checkReference, choice, positiveId, reference } from './gameplay-contract';
import { boolean, fields, integer, list, object, text } from './schema';

const line = object({ body: boolean, crystal: boolean, date: text, ...fields(integer, 'days rate unit count amount jadeUnit') }, ['crystal', 'jadeUnit']);
const item = object(
  {
    category: text,
    id: integer,
    name: text,
    grade: text,
    upgraded: boolean,
    book: boolean,
    returned: boolean,
    lines: list(line),
    ...fields(integer, 'ore refineMaterial stone wash paid crystalPaid crystalAmount count amount jadeBody jadeMaterials jadeDao')
  },
  ['category', 'ore', 'refineMaterial', 'stone', 'book', 'returned', 'lines', 'crystalPaid', 'crystalAmount', 'jadeBody', 'jadeMaterials', 'jadeDao']
);
const result = object(
  {
    category: text,
    mode: text,
    book: boolean,
    item,
    items: list(item),
    ...fields(integer, 'page pages total balance crystalBalance'),
    reason: text,
    reference: text
  },
  ['category', 'book', 'item', 'items', 'page', 'pages', 'total', 'balance', 'crystalBalance', 'reason', 'reference']
);
const category = choice('soul_artifact', 'skill_book', 'equipment');
const label = (kind: string) => (kind === 'equipment' ? '装备' : kind === 'skill_book' ? '功法' : '本命物');
const byReference = (action: 'confirm' | 'cancel', verb: string) => mutation<{ reference: string }>(
    verb + '原回收报价。确认前展示物品、灵晶和道晶明细及永久消失风险，必须取得玩家明确同意。按 mode 判断实际结果。',
    'recycle.command',
    object({ reference }),
    result,
    i => '/' + verb + ' ' + i.reference,
    data => parseRecycle(data, action),
    i => ({ category: 'soul_artifact', action, reference: i.reference }),
    i => checkReference(i.reference, 'rc')
  );

export const recycleActions = {
  get_recyclable_items: observation<{ category: string; page?: number }>(
    '分页查看本人可回收装备、本命物或功法，以服务端资格为准。',
    'recycle.command',
    object({ category, page: { type: 'integer', minimum: 1, maximum: 9999999 } }, ['page']),
    result,
    i => `/回收 ${label(i.category)} p${i.page ?? 1}`,
    (data, i) => parseRecycle(data, 'list', undefined, i.category === 'skill_book', i.category === 'equipment'),
    i => ({ category: i.category, page: i.page ?? 1, action: 'list' })
  ),
  preview_recycle: mutation<{ category: string; id: number }>(
    '预览本人指定物品的回收报价和明细，不执行回收。',
    'recycle.command',
    object({ category, id: positiveId }),
    result,
    i => `/回收 ${label(i.category)} ${i.id}`,
    (data, i) => parseRecycle(data, 'quote', i.id, i.category === 'skill_book', i.category === 'equipment'),
    i => ({ ...i, action: 'quote' })
  ),
  get_recycle_details: observation<{ reference: string; page?: number }>(
    '用原报价查询回收明细或已完成的回执。',
    'recycle.command',
    object({ reference, page: { type: 'integer', minimum: 1, maximum: 9999 } }, ['page']),
    result,
    i => `/回收明细 ${i.reference} p${i.page ?? 1}`,
    data => parseRecycle(data, 'detail'),
    i => ({ category: 'soul_artifact', action: 'detail', reference: i.reference, page: i.page ?? 1 }),
    i => checkReference(i.reference, 'rc')
  ),
  confirm_recycle: byReference('confirm', '确认回收'),
  cancel_recycle: byReference('cancel', '取消回收')
};
