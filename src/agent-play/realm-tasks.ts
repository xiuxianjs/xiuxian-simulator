import type { Realm } from './goal-review';

export type RealmTask = {
  id: string;
  label: string;
  detail: string;
  met: boolean;
  needs: string[];
  watch: string[];
  next: string;
};

const realm = 'realm.changed';
const cultivation = ['cultivation.settled', 'cultivation.due'];
const inventory = 'inventory.changed';

export const realmSignals = new Set([realm, ...cultivation, inventory]);

// A minor breakthrough takes precedence over a later major promotion.
// Only the overview can establish eligibility. Meeting prerequisites alone cannot.
export function realmTasks(current: Realm): RealmTask[] {
  const { breakthrough, promotion, experience } = current;
  const major = !breakthrough.nextRealm;
  const path = major ? promotion : breakthrough;
  const target = major ? '晋升' : '突破';
  const eligible = major ? promotion.canPromote : breakthrough.canBreak;

  if (!path.nextRealm) {
    return [];
  }
  if (!Number.isSafeInteger(experience) || !Number.isSafeInteger(path.requiredExp) || path.requiredExp < 0 || typeof eligible !== 'boolean') {
    throw new Error('修为条件无效');
  }
  const missing: string[] = [];
  const hidden = path.materialsHidden === true || !Array.isArray(path.materials);

  if (!hidden) {
    for (const row of path.materials!) {
      const { itemName, requiredQuantity, currentQuantity, sufficient } = row;

      if (
        !itemName ||
        !Number.isSafeInteger(requiredQuantity) ||
        !Number.isSafeInteger(currentQuantity) ||
        requiredQuantity < 0 ||
        currentQuantity < 0 ||
        sufficient !== currentQuantity >= requiredQuantity
      ) {
        throw new Error('材料条件无效');
      }
      if (!sufficient) {
        missing.push(itemName + '还缺' + (requiredQuantity - currentQuantity));
      }
    }
  }
  const gap = Math.max(0, path.requiredExp - experience);

  if (eligible && (gap || missing.length)) {
    throw new Error('资格与前提冲突');
  }
  const shortage = missing.join('、');
  const materialMet = hidden ? eligible : !shortage;

  return [
    {
      id: 'experience',
      label: '修为',
      detail: gap ? '还差' + gap + '修为' : '已达要求',
      met: gap === 0,
      needs: [],
      watch: cultivation,
      next: '补足修为后重新核对。'
    },
    {
      id: 'materials',
      label: '材料',
      detail: hidden ? '明细未公开' : shortage ? shortage : '无材料缺口',
      met: materialMet,
      needs: [],
      watch: [inventory],
      next: hidden ? '材料明细未公开，请先核对资格。' : shortage ? '按缺口补齐材料（' + shortage + '），如需采购请自行核价。' : ''
    },
    {
      id: 'eligibility',
      label: target + '资格',
      detail: eligible ? '已具备' : '未具备',
      met: eligible,
      needs: ['experience', 'materials'],
      watch: [realm],
      next: '核对' + target + '资格及其他前提。'
    },
    {
      id: 'advance',
      label: '提升一次境界',
      detail: '当前' + current.realm.name + '，目标' + path.nextRealm.name,
      met: false,
      needs: ['eligibility'],
      watch: [realm],
      next: '请本人核对消耗与风险后决定是否' + target + '，助手不会代为操作。'
    }
  ];
}
