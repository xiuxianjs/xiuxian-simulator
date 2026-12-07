import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { parseShopListArgs } from '@src/api/bot/catalog-query-reuse';
import { isSearchReference } from '@src/utils/searchReference';
import { toCurrencyName } from '@src/constants';
import { Format } from 'alemonjs';
import { SHOP_META } from './meta';
import {
  getMarketSecondaryCategoryKey,
  isMarketFilterPrimaryLabel,
  isMarketSecondaryParentLabel,
  MARKET_FILTER_PRIMARY_LABELS,
  MARKET_PRIMARY_CATEGORY_KEYS,
  MARKET_SECONDARY_CATEGORY_LABELS
} from '@src/response/market/categories';

// Fish and spirit pets are player-owned listings in the market.
const SHOP_FILTER_PRIMARY_LABELS = MARKET_FILTER_PRIMARY_LABELS.filter(label => label !== '鱼类' && label !== '灵宠');
const FISHING_FILTERS: Record<string, { category: string; subtype?: string }> = {
  饵料: { category: 'prop', subtype: 'fishing_bait' },
  窝料: { category: 'prop', subtype: 'fishing_chum' },
  钓具: { category: 'fishing_rod' },
  渔具: { category: 'prop', subtype: 'fishing_net' },
  素材: { category: 'material', subtype: 'fishing_material' },
  货币兑换: { category: 'currency' }
};

export interface ShopFilters {
  category?: string;
  subtype?: string;
  keyword?: string;
  availableOnly?: boolean;
  sort?: 'price_asc' | 'price_desc';
}

export function parseShopBrowseCommand(text: string, defaultShopCode?: string) {
  const tokens = text.trim().split(/\s+/);
  const searchIndex = tokens.indexOf('搜索');
  const referenceIndex = tokens.indexOf('搜索续');
  let keyword: string | undefined;
  let pageToken: string | undefined;
  let searchReference: string | undefined;
  let error: string | undefined;

  if (searchIndex >= 0) {
    if (tokens.length > searchIndex + 2 && /^\d+$/.test(tokens.at(-1) ?? '')) {
      pageToken = tokens.pop();
    }
    keyword = tokens.splice(searchIndex + 1).join(' ');
    tokens.pop();
  } else if (referenceIndex >= 0) {
    const [, reference, page] = tokens.splice(referenceIndex);

    if (isSearchReference(reference) && /^[1-9]\d{0,15}$/.test(page ?? '') && Number.isSafeInteger(Number(page))) {
      searchReference = reference;
      pageToken = page;
    } else {
      error = '搜索已失效，请重新输入关键词';
    }
  }
  const parsed = parseShopListArgs(tokens.join(' '), defaultShopCode);

  if (pageToken) {
    parsed.page = Math.max(1, Number(pageToken));
  }
  const filters: ShopFilters = {};
  let categoryLabel = '全部';
  let secondaryLabel: string | undefined;

  const categoryIndex = tokens.indexOf('筛选');
  const fishingAlias = parsed.shopCode === 'FISHING' ? tokens.find(token => Object.hasOwn(FISHING_FILTERS, token)) : undefined;
  const primary = (categoryIndex >= 0 ? tokens[categoryIndex + 1] : undefined) ?? fishingAlias;

  if (primary) {
    if (parsed.shopCode === 'FISHING' && Object.hasOwn(FISHING_FILTERS, primary)) {
      Object.assign(filters, FISHING_FILTERS[primary]);
      categoryLabel = primary;
    } else if (primary === '兑换') {
      filters.category = 'currency';
      categoryLabel = primary;
    } else if (isMarketFilterPrimaryLabel(primary) && SHOP_FILTER_PRIMARY_LABELS.some(label => label === primary)) {
      filters.category = MARKET_PRIMARY_CATEGORY_KEYS[primary]?.type;
      categoryLabel = primary;
      const secondary = tokens[categoryIndex + 2];

      if (isMarketSecondaryParentLabel(primary) && MARKET_SECONDARY_CATEGORY_LABELS[primary].some(label => label === secondary)) {
        const key = getMarketSecondaryCategoryKey(primary, secondary);

        filters.subtype = key?.subtype;
        secondaryLabel = secondary;
      }
    } else {
      error = '未找到这个商品分类';
    }
  }
  if (searchIndex >= 0) {
    if (!keyword) {
      error = '请输入商品名称';
    } else {
      filters.keyword = keyword;
    }
  }
  if (tokens.includes('可购')) {
    filters.availableOnly = true;
  }
  if (tokens.includes('价格升序')) {
    filters.sort = 'price_asc';
  }
  if (tokens.includes('价格降序')) {
    filters.sort = 'price_desc';
  }
  if (filters.sort && !parsed.currencyCode) {
    error = '请先选择币种，再按价格排序';
  }

  return { ...parsed, filters, categoryLabel, secondaryLabel, searchReference, error, spiritPetMarketOnly: primary === '灵宠' };
}

type ShopSelection = ReturnType<typeof parseShopBrowseCommand>;
export function buildShopBrowseCommand(selection: ShopSelection, patch: Partial<ShopSelection> = {}, page: number | string = 1) {
  const next = { ...selection, ...patch };
  const tokens = [next.shopCode ? `/${SHOP_META[next.shopCode]?.listCmd ?? '商店'}` : '/商店'];

  if (next.currencyCode) {
    tokens.push(toCurrencyName(next.currencyCode));
  }
  if (next.categoryLabel !== '全部') {
    tokens.push('筛选', next.categoryLabel, ...(next.secondaryLabel ? [next.secondaryLabel] : []));
  }
  if (next.filters.availableOnly) {
    tokens.push('可购');
  }
  if (next.filters.sort) {
    tokens.push(next.filters.sort === 'price_asc' ? '价格升序' : '价格降序');
  }
  if (next.searchReference) {
    tokens.push('搜索续', next.searchReference);
  }

  return [...tokens, String(page)].join(' ');
}

export function appendShopSearch(md: ReturnType<typeof Format.createMarkdown>, selection: ShopSelection) {
  md.addButton(markdownButtonLabel('搜索'), {
    data: commandText(buildShopBrowseCommand(selection, { searchReference: undefined }).replace(/ 1$/, ' 搜索 ')),
    autoEnter: false
  });
  md.addNewline();
}

export function createShopCategoryFooter(selection: ShopSelection) {
  const labels = selection.shopCode === 'FISHING' ? ['全部', ...Object.keys(FISHING_FILTERS)] : SHOP_FILTER_PRIMARY_LABELS;

  return labels.map(label => ({
    label,
    selected: selection.categoryLabel === label,
    command: buildShopBrowseCommand(selection, { categoryLabel: label, secondaryLabel: undefined })
  }));
}
