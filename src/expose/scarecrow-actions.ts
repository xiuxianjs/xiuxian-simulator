import { parseBackendScarecrow, parseScarecrowLoadout, type BackendScarecrowTarget } from '../api/bot/scarecrow';
import { mutation, observation } from './mutation';
import { choice, positiveId } from './gameplay-contract';
import { fields, integer, list, number, object, page, text } from './schema';

const kind = choice('equipment', 'skill', 'artifact');
const slot = { kind, slot: positiveId };
const options = list(object({ id: integer, name: text }));
const target = object(fields(text, 'realmName hp physicalDefense magicDefense'));
const overrides = list(object({ kind, slot: integer, templateId: integer, name: text, value: integer }, ['value']));
const loadout = object({ target, overrides, slots: options, choices: options, page, total: integer, maxValue: integer }, ['maxValue']);
const exactTarget = (v: BackendScarecrowTarget) => ({
  realmName: v.realmName,
  hp: String(v.hp),
  physicalDefense: String(v.physicalDefense),
  magicDefense: String(v.magicDefense)
});

function decode(data: unknown) {
  const parsed = parseScarecrowLoadout(data);

  return { ...parsed, target: exactTarget(parsed.target) };
}
type Slot = { kind: string; slot: number };

export const scarecrowActions = {
  get_scarecrow_loadout: observation<{ kind?: string }>(
    '查询稻草人模拟配装及指定分类槽位，不改变实际配装。',
    'scarecrow.loadout-view',
    object({ kind }, ['kind']),
    loadout,
    i => '/稻草人 配装' + (i.kind ? ' ' + i.kind : ''),
    decode,
    i => (i.kind ? { kind: i.kind, page: 1 } : {})
  ),
  get_scarecrow_candidates: observation<Slot & { page?: number }>(
    '查询模拟槽位可试用模板及等级上限。',
    'scarecrow.loadout-view',
    object({ ...slot, page }, ['page']),
    loadout,
    i => `/稻草人 配装 ${i.kind} ${i.slot} ${i.page ?? 1}`,
    decode,
    i => ({ ...i, page: i.page ?? 1 })
  ),
  save_scarecrow_loadout: mutation<Slot & { templateId: number; value?: number }>(
    '仅保存模拟试用模板，value 表示等级或功法熟练度。',
    'scarecrow.loadout-save',
    object({ ...slot, templateId: positiveId, value: { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER } }, ['value']),
    loadout,
    i => `/稻草人 试用 ${i.kind} ${i.slot} ${i.templateId}${i.value === undefined ? '' : ' ' + i.value}`,
    decode
  ),
  inherit_scarecrow_slot: mutation<Slot>(
    '指定模拟槽位恢复沿用本人当前配装。',
    'scarecrow.loadout-save',
    object(slot),
    loadout,
    i => `/稻草人 沿用 ${i.kind} ${i.slot}`,
    decode,
    i => ({ ...i, templateId: 0, inherit: true })
  ),
  challenge_scarecrow_loadout: mutation<{ rounds?: number }>(
    '按保存的稻草人配装模拟挑战。伤害、生命和防御以十进制字符串返回。',
    'scarecrow.loadout-challenge',
    object({ rounds: { type: 'integer', minimum: 1, maximum: 20 } }, ['rounds']),
    object(
      {
        logId: text,
        rounds: integer,
        target,
        overrides,
        summary: object({
          ...fields(text, 'totalDamage skillDamage buffDamage maxSingleDamage critRateText buffDamageShareText maxSingleDamageSkill'),
          ...fields(integer, 'totalSkillAttacks critCount maxSingleDamageRound'),
          critRate: number,
          skills: list(object({ skillName: text, count: integer, totalDamage: text, damageShareText: text }))
        })
      },
      ['target', 'overrides']
    ),
    i => '/稻草人配装挑战' + (i.rounds ? ' ' + i.rounds : ''),
    data => {
      const parsed = parseBackendScarecrow(data);
      const s = parsed.summary;

      return {
        ...parsed,
        target: parsed.target && exactTarget(parsed.target),
        summary: {
          ...s,
          totalDamage: String(s.totalDamage),
          skillDamage: String(s.skillDamage),
          buffDamage: String(s.buffDamage),
          maxSingleDamage: String(s.maxSingleDamage),
          skills: s.skills.map(v => ({ ...v, totalDamage: String(v.totalDamage) }))
        }
      };
    },
    i => ({ roundsText: String(i.rounds ?? '') })
  )
};
