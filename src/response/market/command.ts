import type { MarketCategoryKey } from '@src/constants/marketCategories';
import type { MarketBrowseSort as MarketSortKey } from '@src/api/bot/market-browse-query';
import { isMarketSearchReference } from '@src/utils/searchReference';
import {
  getMarketSecondaryCategoryKey,
  isMarketFilterPrimaryLabel,
  isMarketSecondaryParentLabel,
  MARKET_FILTER_PRIMARY_LABELS,
  MARKET_PRIMARY_CATEGORY_KEYS,
  type MarketFilterPrimaryLabel as FilterPrimaryLabel,
  type MarketFilterSecondaryLabel as FilterSecondaryLabel
} from '@src/response/market/categories';
import type { GuiButton } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';

type SortLabel = '最新' | '价格升序' | '价格降序' | '品级升序' | '品级降序';
export type MarketCommandMode = 'browse' | 'search' | 'filter';

type ParsedMarketCommandBase = {
  mode: MarketCommandMode;
  sortCN: SortLabel;
  sort: MarketSortKey;
  page: number;
  command: string;
  pageCommand: string;
  title: string;
};

export type ParsedMarketCommand = ParsedMarketCommandBase & {
  keyword?: string;
  searchReference?: string;
  categoryCN?: string;
  categoryKey?: MarketCategoryKey;
  primaryCategoryCN?: FilterPrimaryLabel;
  secondaryCategoryCN?: FilterSecondaryLabel;
  missing?: 'keyword' | 'category';
  invalidText?: string;
};

const MARKET_PREFIX_RE = /^(?:!|！|\/|#|＃)?(?:交易所|珍宝楼)\s*/;
const MARKET_DISPLAY_NAME = '珍宝楼';
const MARKET_ENTRY_COMMAND = '/珍宝楼';

// The array order also defines the numeric sort codes in search buttons.
const SORT_OPTIONS: Array<{ label: SortLabel; key: MarketSortKey; aliases: string[] }> = [
  { label: '最新', key: 'latest', aliases: ['最新'] },
  { label: '价格升序', key: 'price_asc', aliases: ['价格升序'] },
  { label: '价格降序', key: 'price_desc', aliases: ['价格降序'] },
  { label: '品级升序', key: 'grade_asc', aliases: ['品级升序'] },
  { label: '品级降序', key: 'grade_desc', aliases: ['品级降序'] }
];

const SORT_ALIAS_TO_LABEL = SORT_OPTIONS.reduce<Record<string, SortLabel>>((acc, option) => {
  option.aliases.forEach(alias => {
    acc[alias] = option.label;
  });

  return acc;
}, {});

const SORT_LABEL_TO_KEY = SORT_OPTIONS.reduce<Record<SortLabel, MarketSortKey>>(
  (acc, option) => {
    acc[option.label] = option.key;

    return acc;
  },
  {} as Record<SortLabel, MarketSortKey>
);

const getFilterCategoryDisplay = (primaryCategoryCN?: FilterPrimaryLabel, secondaryCategoryCN?: FilterSecondaryLabel): string | undefined => {
  if (!primaryCategoryCN) {
    return undefined;
  }

  if (!secondaryCategoryCN) {
    return primaryCategoryCN;
  }

  return `${primaryCategoryCN}/${secondaryCategoryCN}`;
};

const resolveFilterCategory = (
  primaryCategoryCN?: FilterPrimaryLabel,
  secondaryCategoryCN?: FilterSecondaryLabel
): { categoryCN?: string; categoryKey?: MarketCategoryKey; invalidText?: string } => {
  if (!primaryCategoryCN) {
    return {};
  }

  if (primaryCategoryCN === '全部') {
    return { categoryCN: '全部' };
  }

  if (!secondaryCategoryCN) {
    return {
      categoryCN: getFilterCategoryDisplay(primaryCategoryCN),
      categoryKey: MARKET_PRIMARY_CATEGORY_KEYS[primaryCategoryCN]
    };
  }

  if (!isMarketSecondaryParentLabel(primaryCategoryCN)) {
    return { invalidText: `${primaryCategoryCN} ${secondaryCategoryCN}` };
  }

  const categoryKey = getMarketSecondaryCategoryKey(primaryCategoryCN, secondaryCategoryCN);

  if (!categoryKey) {
    return { invalidText: `${primaryCategoryCN} ${secondaryCategoryCN}` };
  }

  return {
    categoryCN: getFilterCategoryDisplay(primaryCategoryCN, secondaryCategoryCN),
    categoryKey
  };
};

const normalizePage = (value?: string): number => {
  const page = Number(value ?? 1);

  if (!Number.isFinite(page)) {
    return 1;
  }

  return Math.max(1, Math.floor(page));
};

const resolveSortLabel = (input?: string): SortLabel => {
  if (!input) {
    return '最新';
  }

  return SORT_ALIAS_TO_LABEL[input] ?? '最新';
};

const popTrailingPage = (tokens: string[]): number => {
  const last = tokens[tokens.length - 1];

  if (!last || !/^\d+$/.test(last)) {
    return 1;
  }

  tokens.pop();

  return normalizePage(last);
};

const popTrailingSortLabel = (tokens: string[]): SortLabel => {
  const last = tokens[tokens.length - 1];

  if (!last || !SORT_ALIAS_TO_LABEL[last]) {
    return '最新';
  }

  tokens.pop();

  return resolveSortLabel(last);
};

export const buildMarketCommand = (input: {
  mode: MarketCommandMode;
  keyword?: string;
  primaryCategoryCN?: FilterPrimaryLabel;
  secondaryCategoryCN?: FilterSecondaryLabel;
  sortCN?: string;
  page?: number | string;
}): string => {
  const page = normalizePage(typeof input.page === 'number' ? String(input.page) : input.page);
  const sortCN = resolveSortLabel(input.sortCN);

  if (input.mode === 'search') {
    if (!input.keyword) {
      return `${MARKET_ENTRY_COMMAND} 搜索`;
    }

    return `${MARKET_ENTRY_COMMAND} 搜索 ${input.keyword} ${sortCN} ${page}`;
  }

  if (input.mode === 'filter') {
    if (!input.primaryCategoryCN) {
      return `${MARKET_ENTRY_COMMAND} 筛选`;
    }

    const categoryTokens = input.secondaryCategoryCN ? `${input.primaryCategoryCN} ${input.secondaryCategoryCN}` : input.primaryCategoryCN;

    return `${MARKET_ENTRY_COMMAND} 筛选 ${categoryTokens} ${sortCN} ${page}`;
  }

  if (sortCN === '最新') {
    return `${MARKET_ENTRY_COMMAND} ${page}`;
  }

  return `${MARKET_ENTRY_COMMAND} ${sortCN} ${page}`;
};

const buildPageCommand = (input: {
  mode: Exclude<MarketCommandMode, 'search'>;
  primaryCategoryCN?: FilterPrimaryLabel;
  secondaryCategoryCN?: FilterSecondaryLabel;
  sortCN?: string;
}): string => {
  const sortCN = resolveSortLabel(input.sortCN);

  if (input.mode === 'filter') {
    if (!input.primaryCategoryCN) {
      return `${MARKET_ENTRY_COMMAND} 筛选`;
    }

    const categoryTokens = input.secondaryCategoryCN ? `${input.primaryCategoryCN} ${input.secondaryCategoryCN}` : input.primaryCategoryCN;

    return `${MARKET_ENTRY_COMMAND} 筛选 ${categoryTokens} ${sortCN} {page}`;
  }

  if (sortCN === '最新') {
    return `${MARKET_ENTRY_COMMAND} {page}`;
  }

  return `${MARKET_ENTRY_COMMAND} ${sortCN} {page}`;
};

const buildTitle = (mode: MarketCommandMode, categoryCN?: string): string => {
  if (mode === 'filter' && categoryCN) {
    return categoryCN === '全部' ? `${MARKET_DISPLAY_NAME}筛选` : `${MARKET_DISPLAY_NAME}筛选：${categoryCN}`;
  }

  if (mode === 'search') {
    return `${MARKET_DISPLAY_NAME}搜索`;
  }

  if (mode === 'filter') {
    return `${MARKET_DISPLAY_NAME}筛选`;
  }

  return MARKET_DISPLAY_NAME;
};

export const parseMarketCommand = (text: string): ParsedMarketCommand | null => {
  const normalized = String(text ?? '').trim();

  if (!/^(?:!|！|\/|#|＃)?(?:交易所|珍宝楼)(?:\s+.+)?$/.test(normalized)) {
    return null;
  }

  const argsText = normalized.replace(MARKET_PREFIX_RE, '').trim();

  if (!argsText) {
    return {
      mode: 'browse',
      sortCN: '最新',
      sort: 'latest',
      page: 1,
      command: buildMarketCommand({ mode: 'browse', page: 1 }),
      pageCommand: buildPageCommand({ mode: 'browse', sortCN: '最新' }),
      title: buildTitle('browse')
    };
  }

  const tokens = argsText.split(/\s+/).filter(Boolean);
  const first = tokens[0];

  if (first === '续' && tokens.length === 4 && isMarketSearchReference(tokens[1]) && /^[0-4]$/.test(tokens[2]) && /^[1-9]\d{0,15}$/.test(tokens[3])) {
    const sortCN = SORT_OPTIONS[Number(tokens[2])].label;
    const page = normalizePage(tokens[3]);
    const searchReference = tokens[1];

    return {
      mode: 'search',
      searchReference,
      sortCN,
      sort: SORT_LABEL_TO_KEY[sortCN],
      page,
      command: marketSearchCommand(searchReference, sortCN, page),
      pageCommand: marketSearchCommand(searchReference, sortCN, '{page}'),
      title: buildTitle('search')
    };
  }

  if (first === '搜索') {
    const working = tokens.slice(1);
    const page = popTrailingPage(working);
    const sortCN = popTrailingSortLabel(working);
    const keyword = working.join(' ').trim();

    return {
      mode: 'search',
      keyword: keyword || undefined,
      sortCN,
      sort: SORT_LABEL_TO_KEY[sortCN],
      page,
      missing: keyword ? undefined : 'keyword',
      command: buildMarketCommand({ mode: 'search', keyword, sortCN, page }),
      pageCommand: '',
      title: buildTitle('search')
    };
  }

  if (first === '筛选') {
    const working = tokens.slice(1);
    const page = popTrailingPage(working);
    const sortCN = popTrailingSortLabel(working);
    const [primaryToken, secondaryToken, ...restTokens] = working;
    const primaryCategoryCN = primaryToken && isMarketFilterPrimaryLabel(primaryToken) ? primaryToken : undefined;
    const secondaryCategoryCN = secondaryToken as FilterSecondaryLabel | undefined;
    const invalidText = restTokens.length > 0 ? working.join(' ') : undefined;
    const resolvedCategory = invalidText ? { invalidText } : resolveFilterCategory(primaryCategoryCN, secondaryCategoryCN);
    const missing = working.length === 0 ? 'category' : primaryCategoryCN ? undefined : 'category';

    return {
      mode: 'filter',
      categoryCN: resolvedCategory.categoryCN,
      categoryKey: resolvedCategory.categoryKey,
      primaryCategoryCN,
      secondaryCategoryCN,
      sortCN,
      sort: SORT_LABEL_TO_KEY[sortCN],
      page,
      missing,
      invalidText: resolvedCategory.invalidText,
      command: buildMarketCommand({ mode: 'filter', primaryCategoryCN, secondaryCategoryCN, sortCN, page }),
      pageCommand: buildPageCommand({ mode: 'filter', primaryCategoryCN, secondaryCategoryCN, sortCN }),
      title: buildTitle('filter', resolvedCategory.categoryCN)
    };
  }

  const working = tokens.slice();
  const page = popTrailingPage(working);
  const sortCN = popTrailingSortLabel(working);
  const invalidText = working.join(' ').trim() || undefined;

  return {
    mode: 'browse',
    sortCN,
    sort: SORT_LABEL_TO_KEY[sortCN],
    page,
    invalidText,
    command: buildMarketCommand({ mode: 'browse', sortCN, page }),
    pageCommand: buildPageCommand({ mode: 'browse', sortCN }),
    title: buildTitle('browse')
  };
};

export const shouldQueryMarket = (parsed: ParsedMarketCommand): boolean => {
  if (parsed.invalidText) {
    return false;
  }

  if (parsed.mode === 'search') {
    return Boolean(parsed.keyword ?? parsed.searchReference);
  }

  if (parsed.mode === 'filter') {
    return Boolean(parsed.primaryCategoryCN) && !parsed.invalidText;
  }

  return true;
};

export const getMarketHeaderButtons = (): GuiButton[] => [
  { label: '珍宝楼', command: '/珍宝楼 1' },
  // { label: '小店', command: '/小店' }, // 小店下架
  { label: '记录', command: '/我的交易记录' },
  { label: '上架', command: '/交易上架' },
  { label: '信誉', command: '/信誉分' }
];

const buildButtonRow = (labels: readonly string[], buildCommand: (label: string) => string): GuiButton[] => {
  return labels.map(label => ({ label, command: buildCommand(label) }));
};

export const marketSearchCommand = (reference: string, sort: SortLabel, page: number | string): string => {
  const sortCode = SORT_OPTIONS.findIndex(option => option.label === sort);

  return `${MARKET_ENTRY_COMMAND} 续 ${reference} ${sortCode} ${page}`;
};

export const createMarketCommandBar = (parsed: ParsedMarketCommand, reference?: string): GuiButton[][] => {
  const sortedCommand = (sortCN: string) => parsed.mode === 'search'
      ? reference
        ? marketSearchCommand(reference, resolveSortLabel(sortCN), 1)
        : '/珍宝楼 搜索'
      : buildMarketCommand({
          mode: parsed.mode === 'filter' && parsed.primaryCategoryCN ? 'filter' : 'browse',
          primaryCategoryCN: parsed.primaryCategoryCN,
          secondaryCategoryCN: parsed.secondaryCategoryCN,
          sortCN,
          page: 1
        });

  return [
    [
      { label: '我的上架', command: '/我的上架' },
      { label: '记录', command: '/我的交易记录' },
      { label: '搜索', command: '/珍宝楼 搜索' }
    ],
    buildButtonRow(MARKET_FILTER_PRIMARY_LABELS, label => buildMarketCommand({ mode: 'filter', primaryCategoryCN: label as FilterPrimaryLabel, sortCN: '最新', page: 1 })
    ).map(button => ({ ...button, selected: shouldQueryMarket(parsed) && button.label === (parsed.primaryCategoryCN ?? '全部') })),
    buildButtonRow(['价格升序', '价格降序'], sortedCommand),
    buildButtonRow(['品级升序', '品级降序'], sortedCommand)
  ];
};

export const appendMarketCommandGuide = (md: ReturnType<typeof Format.createMarkdown>, parsed: ParsedMarketCommand) => {
  if (parsed.invalidText) {
    md.addText('未识别该筛选，请选择下方分类。');
  } else if (parsed.mode === 'search' && !shouldQueryMarket(parsed)) {
    md.addText('搜索物品：/珍宝楼 搜索 名称');
  } else if (parsed.mode === 'filter' && !parsed.categoryCN) {
    md.addText('请选择下方分类。');
  }
};

export const getMarketEmptyText = (parsed: ParsedMarketCommand): string => {
  if (parsed.mode === 'search' && shouldQueryMarket(parsed)) {
    return '未找到匹配结果';
  }

  if (parsed.mode === 'filter' && parsed.categoryCN) {
    if (parsed.categoryCN === '灵宠') {
      return '暂无灵宠挂单';
    }

    return parsed.categoryCN === '全部' ? '当前没有可展示的上架物品' : `${parsed.categoryCN}分类暂无上架物品`;
  }

  return '暂无上架物品';
};
