import { record } from '@src/api/schemas/ranking-values';

export const petDungeonList = { label: '查看秘境', command: '/查看秘境' };
export const petEventList = { label: '秘境灵宠事件', command: '/秘境灵宠事件' };
export const petOwnerRealm = { label: '我的境界', command: '/我的境界' };
export const ownedPetList = { label: '查看全部灵宠', command: '/我的灵宠' };

export function firstPetGuidance() {
  return {
    lines: ['状态：你还没有灵宠', '建议：打开秘境详情查看灵宠掉落。扫荡命中后，可在 30 分钟内收取。'],
    actions: [petDungeonList, petEventList]
  };
}

export function petAvailability(value: unknown) {
  if (!value || typeof value !== 'object') {
    return undefined;
  }
  const data = record(value);
  const { pending, entered, listed } = data;

  return typeof pending === 'boolean' && typeof entered === 'boolean' && typeof listed === 'boolean'
    ? { pending, entered, listed }
    : undefined;
}
