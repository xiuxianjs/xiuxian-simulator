import { ExposeError } from 'alemonjs';
import { parseEncounter, parseEncounterReceipt } from '../response/onlineEncounter/view';
import { parsePursuitBoard, parsePursuitFight, parsePursuitPublish, parsePursuitReceipt } from '../api/bot/pk-pursuit';
import { mutation, observation } from './mutation';
import { boolean, integer, list, object, page, text } from './schema';
import { checkReference, positiveId, reference } from './gameplay-contract';

const offer = { reportId: integer, defenderName: text, bounty: integer, loss: integer, deadline: text, fighting: boolean };
const publish = object({ reportId: integer, bounty: integer, deadline: text, confirmation: text });
const confirm = object({ confirmation: reference });

export const encounterActions = {
  get_pending_encounter: observation(
    '查询我的在线奇遇。未返回 pending 表示当前无待选奇遇。按原顺序展示两个选项，不代选。',
    'online-encounter.pending',
    object({}),
    object({ pending: object({ id: text, title: text, intro: text, options: list(text), expiresAt: text }) }, ['pending']),
    () => '/我的奇遇',
    data => ({ pending: parseEncounter((data as { pending: unknown }).pending) })
  ),
  claim_online_encounter: mutation<{ id: string; choice: number }>(
    '仅按玩家明确选择领取当前奇遇，id 保留原字符串，choice 取 1 或 2。',
    'online-encounter.claim',
    object({ id: { type: 'string', minLength: 1, maxLength: 20 }, choice: { type: 'integer', minimum: 1, maximum: 2 } }),
    object({ title: text, reveal: text, reward: object({ name: text, quantity: integer }) }),
    i => `/奇遇选择 ${i.id} ${i.choice}`,
    parseEncounterReceipt,
    i => i,
    i => {
      if (!/^[1-9]\d{0,19}$/.test(i.id)) {
        throw new ExposeError('INVALID_INPUT', '请使用我的奇遇返回的编号');
      }
    }
  ),
  get_pursuit_board: observation<{ page?: number }>(
    '分页查询追击榜、委托赏金和截止时间。',
    'pvp.pursuit-board',
    object({ page }, ['page']),
    object({ items: list(object(offer)), page, count: integer }),
    i => `/追击榜 ${i.page ?? 1}`,
    parsePursuitBoard,
    i => ({ page: i.page ?? 1 })
  ),
  preview_pursuit_publish: mutation<{ reportId: number; bounty: number }>(
    '预览委托追回，展示赏金和截止时间，尚未发布。',
    'pvp.pursuit-publish-preview',
    object({ reportId: positiveId, bounty: positiveId }),
    publish,
    i => `/委托追回 ${i.reportId} ${i.bounty}`,
    parsePursuitPublish
  ),
  confirm_pursuit_publish: mutation<{ confirmation: string }>(
    '玩家确认赏金后用原委托引用发布追回。',
    'pvp.pursuit-publish',
    confirm,
    publish,
    i => `/确认追回 ${i.confirmation}`,
    parsePursuitPublish,
    i => i,
    i => checkReference(i.confirmation, 'pp')
  ),
  preview_pursuit_fight: mutation<{ reportId: number }>(
    '预览帮追回的目标、风险及分配。',
    'pvp.pursuit-fight-preview',
    object({ reportId: positiveId }),
    object({ ...offer, share: integer, recycled: integer, confirmation: text }),
    i => `/帮追回 ${i.reportId}`,
    parsePursuitFight
  ),
  confirm_pursuit_fight: mutation<{ confirmation: string }>(
    '玩家确认后用原出战引用追击，按 state 区分胜负和作废。',
    'pvp.pursuit-fight',
    confirm,
    object({ state: text, reportId: integer, bounty: integer, battleId: text, loss: integer, share: integer, recycled: integer }, ['battleId']),
    i => `/确认追击 ${i.confirmation}`,
    parsePursuitReceipt,
    i => i,
    i => checkReference(i.confirmation, 'pf')
  )
};
