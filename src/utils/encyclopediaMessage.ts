import { Format } from 'alemonjs';
import { FormatGui } from './messageHelper';
import { createOnlineUrl } from './onlineUrl';

const categories = ['道具', '材料', '装备', '天工', '功法', '本命', '秘境', '凶兽', '货币', '境界', '称号', '宝物', '天赋'];
const publicSubCategories: Record<string, readonly string[]> = {
  道具: ['丹药', '丹方', '其它', '礼物'],
  材料: ['草药', '其它'],
  装备: ['武器', '衣服', '鞋', '头饰', '羽翼'],
  功法: ['战技', '被动技', '神通'],
  宝物: ['普通', '优秀', '精良', '稀有', '史诗', '神话']
};
const usage = '用法：/图鉴 [分类] [子分类]；/图鉴详情 <分类> <编号>。';

type EncyclopediaTarget = { category?: string; subCategory?: string; entryId?: number; legacyPage?: boolean; chooseSubCategory?: boolean };

export function encyclopediaUrl(target: EncyclopediaTarget = {}): string {
  const url = createOnlineUrl('/components/encyclopedia');

  if (target.category) {
    url.searchParams.set('category', target.category);
  }
  if (target.subCategory) {
    url.searchParams.set('subCategory', target.subCategory);
  }
  if (target.entryId) {
    url.searchParams.set('entryId', String(target.entryId));
  }

  return url.href;
}

export function parseEncyclopediaLinkCommand(text: string, detail = false): EncyclopediaTarget | string {
  const command = detail ? '图鉴详情' : '图鉴';
  const match = text.trim().match(new RegExp(`^[/#＃]?${command}(?:\\s+(.*))?$`));

  if (!match) {
    return usage;
  }
  const args = match[1]?.trim().split(/\s+/).filter(Boolean) ?? [];
  const category = args[0] === '本命物' ? '本命' : args[0];

  if (category && !categories.includes(category)) {
    return `可查分类：${categories.join('、')}。${usage}`;
  }
  if (detail) {
    const entryId = Number(args[1]);

    if (args.length !== 2 || !/^\d+$/.test(args[1]) || !Number.isSafeInteger(entryId) || entryId <= 0) {
      return usage;
    }

    return { category, entryId };
  }
  const legacyPage = args.length > 1 && /^p\d+$/.test(args[args.length - 1]);

  if (legacyPage) {
    args.pop();
  }
  if (args.length > 2) {
    return usage;
  }

  const subCategory = args[1];

  if (subCategory && !publicSubCategories[category]?.includes(subCategory)) {
    return { category, legacyPage, chooseSubCategory: true };
  }

  return { category, subCategory, legacyPage };
}

/** Public query links use the same native link buttons as battle memories. */
export function EncyclopediaFormatGui(params: { text: string; detail?: boolean; bid?: string; isPrivate: boolean }) {
  const target = parseEncyclopediaLinkCommand(params.text, params.detail);
  const content = Format.createMarkdown();
  const valid = typeof target !== 'string';

  content.addText(valid ? '图鉴已整理为网页查询，无需登录。' : target);
  if (valid && target.category) {
    content.addNewline();
    content.addText(`查阅：${[target.category, target.subCategory, target.entryId && `编号 ${target.entryId}`].filter(Boolean).join(' · ')}`);
  }
  if (valid && target.legacyPage) {
    content.addNewline();
    content.addText('旧页码参数不再使用，请在网页图鉴内继续浏览。');
  }
  if (valid && target.chooseSubCategory) {
    content.addNewline();
    content.addText('请在网页图鉴内选择可用子分类。');
  }

  return FormatGui({
    bid: params.bid,
    isPrivate: params.isPrivate,
    title: params.detail ? '图鉴详情' : '图鉴',
    content,
    keyboard: [{ label: valid ? (params.detail ? '查看图鉴详情' : '打开图鉴') : '打开全部图鉴', command: encyclopediaUrl(valid ? target : {}), type: 'link' }],
    bar: false
  });
}
