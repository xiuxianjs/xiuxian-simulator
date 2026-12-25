import { CATEGORY_NAMES } from '@src/constants/newStorage';
import { isSearchReference } from '@src/utils/searchReference';

export const categories = { ...CATEGORY_NAMES, fish: '渔获' };
export const searchUnavailable = '储物袋搜索暂不可用，请稍后重试';

type SearchItem = {
  id: number;
  speciesId?: string;
  name: string;
  category: keyof typeof categories;
  subtype: string;
  quantity: number;
};

export function parseStorageSearch(value: unknown) {
  const isObject = (data: unknown): data is Record<string, unknown> => typeof data === 'object' && data !== null && !Array.isArray(data);
  const isCount = (data: unknown): data is number => typeof data === 'number' && Number.isSafeInteger(data) && data >= 0;
  const isItem = (item: unknown): item is SearchItem => isObject(item) &&
    typeof item.name === 'string' &&
    item.name.length > 0 &&
    typeof item.category === 'string' &&
    Object.hasOwn(categories, item.category) &&
    typeof item.subtype === 'string' &&
    isCount(item.quantity) &&
    item.quantity > 0 &&
    isCount(item.id) &&
    (item.category === 'fish' ? typeof item.speciesId === 'string' && /^[a-z0-9_-]+$/i.test(item.speciesId) : item.id > 0);

  if (
    !isObject(value) ||
    !Array.isArray(value.items) ||
    value.items.length > 5 ||
    !value.items.every(isItem) ||
    !isCount(value.page) ||
    value.page < 1 ||
    !isCount(value.totalPages) ||
    value.totalPages < value.page ||
    !isCount(value.total)
  ) {
    throw new Error(searchUnavailable);
  }

  const { items, page, totalPages, total, searchReference } = value;

  return { items: items, page, totalPages, total, searchReference: isSearchReference(searchReference) ? searchReference : undefined };
}
