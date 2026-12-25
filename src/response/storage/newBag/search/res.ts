import { SUBCATEGORY_NAMES } from '@src/constants/newStorage';
import { selects } from '@src/response/config';
import { errorBubble, listBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { isSearchReference } from '@src/utils/searchReference';
import { useMessage } from '@src/utils/useMessage';
import { onResponse, useEvent } from 'alemonjs';
import { bagSearchButton } from '../tabs';
import { categories, parseStorageSearch, searchUnavailable } from './contract';

const fishingSubtypes: Record<string, string> = {
  fishing_bait: '鱼饵',
  fishing_chum: '窝料',
  fishing_net: '渔网',
  fishing_material: '垂钓素材'
};
const footer = [
  { ...bagSearchButton, label: '重新搜索' },
  { label: '返回储物袋', command: '/储物袋' }
];
const feedback = {
  name: '请输入 1 至 80 个字符的物品名称',
  page: '请输入有效的页码',
  expired: '搜索已失效，请重新输入关键词',
  unavailable: searchUnavailable
};

function parseArguments(text: string) {
  const command = /^(?:[!！/#＃]\s*)?(?:我的)?(?:储物袋|背包)\s*搜索(续)?(?:\s+([\s\S]*))?$/u.exec(text.trim());
  const tokens = (command?.[2] ?? '').split(/\s+/);
  const validPage = (page: number) => Number.isSafeInteger(page) && page >= 1;

  if (command?.[1]) {
    const [searchReference, rawPage] = tokens;
    const page = Number(rawPage);

    return tokens.length === 2 && isSearchReference(searchReference) && /^\d+$/.test(rawPage) && validPage(page)
      ? { page, searchReference }
      : { error: feedback.expired };
  }

  const last = tokens.at(-1) ?? '';
  const page = tokens.length > 1 && /^\d+$/.test(last) ? Number(tokens.pop()) : 1;
  const keyword = tokens.join(' ');

  if (!keyword || [...keyword].length > 80) {
    return { error: feedback.name };
  }

  return validPage(page) ? { page, keyword } : { error: feedback.page };
}

export default onResponse(selects, async event => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const common = { isPrivate: event.isPrivate ?? false, bid: event.UserId, title: '储物袋 · 搜索结果', footer };
  const sendError = async (reason: string) => {
    await message.send(errorBubble({ ...common, reason }));
  };
  const { error, ...args } = parseArguments(event.MessageText ?? '');

  if (error) {
    await sendError(error);

    return;
  }

  const result = await runRobotBusiness(
    event,
    'storage.search',
    args,
    parseStorageSearch,
    next,
    async reply => {
      await sendError(Object.values(feedback).includes(reply.text) ? reply.text : feedback.unavailable);
    },
    undefined,
    async () => {
      await sendError(feedback.unavailable);

      return true;
    }
  );

  if (result.handled) {
    return;
  }

  const { items, page, totalPages, total, searchReference } = result.data;
  const sections = items.map(item => {
    const subtype =
      item.category === 'prop' || item.category === 'material' ? (SUBCATEGORY_NAMES[item.subtype] ?? fishingSubtypes[item.subtype]) : item.subtype;

    return {
      title: item.name,
      id: item.category === 'fish' ? item.speciesId : item.id,
      lines: [`类型：${categories[item.category]}${subtype ? ` · ${subtype}` : ''}`, `数量：${item.quantity}`]
    };
  });

  if (!items.length) {
    sections.push({ title: '', id: undefined, lines: ['储物袋中没有匹配的物品'] });
  }
  if (totalPages > 1 && !searchReference) {
    sections.push({ title: '', id: undefined, lines: ['搜索续查暂不可用，请重新输入关键词。'] });
  }

  await message.send(
    listBubble({
      ...common,
      items: sections,
      nav:
        totalPages > 1 && searchReference ? { current: page, total: totalPages, count: total, command: `/储物袋 搜索续 ${searchReference} {page}` } : undefined
    })
  );
});
