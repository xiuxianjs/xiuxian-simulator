import { publishMarketListing } from './market-events';
import { parseRobotMarketBrowse, parseRobotMarketMessage, parseRobotMarketPurchase } from '../api/bot/market-robot-query';
import { parseMyMarketListings } from '../api/bot/my-market-listings';
import { parseRobotMarketSell } from '../api/bot/market-sell-query';
import { parseBackendMarketSellable } from '../api/bot/market-trade';
import { parseBackendMarketTrades } from '../api/bot/queries';
import { parseMarketCredibility } from '../api/bot/market-credibility';
import { confirmationReferenceSchema, validateConfirmationReference } from './confirmation';
import { mutation, observation } from './mutation';
import { boolean, fields, integer, list, object, page, text } from './schema';
import { ExposeError } from 'alemonjs';
import { validFishingReference } from '../api/bot/fishing';

const pagination = object(fields(integer, 'currentPage totalPages total'));
const commonItem = {
  ...fields(integer, 'listingId quantity unitPriceAmount'),
  ...fields(text, 'itemCategory itemCategoryLabel itemName currencyCode currencyName')
};
const id = { type: 'integer' as const, minimum: 1, maximum: Number.MAX_SAFE_INTEGER };

type MarketCategory = 'prop' | 'material' | 'equipment' | 'profession_tool' | 'skill_book' | 'soul_artifact' | 'fish';
type BrowseInput = {
  page?: number;
  keyword?: string;
  category?: MarketCategory;
  subtype?: string;
  sort?: 'latest' | 'price_asc' | 'price_desc' | 'grade_asc' | 'grade_desc';
};
const legacyCategory = { type: 'string' as const, enum: ['prop', 'material', 'equipment', 'profession_tool', 'skill_book', 'soul_artifact'] };
const category = { ...legacyCategory, enum: [...legacyCategory.enum, 'fish'] };
const catchIdentifier = { type: 'string' as const, minLength: 1, maxLength: 40 };
const priceRange = object({
  ...fields(integer, 'minPrice maxPrice referencePrice templateItemId maxListingQuantity'),
  source: text,
  credibilityReady: boolean,
  fixedQuantity: boolean
});

export const marketActions = {
  get_fish_market_listing_price_range: observation<{ catchId: string }>(
    '查询本人原鱼实例的整尾灵晶报价与重量参考，不上架；catchId为完整字符串，不是普通物品编号。',
    'market.sell',
    object({ catchId: catchIdentifier }),
    object({ range: priceRange }),
    input => `/交易上架 鱼类 ${input.catchId}`,
    (data, _input, uid) => {
      const result = parseRobotMarketSell(data, 'start', 'fish', uid);

      if (result.mode !== 'start' || result.listingId || result.fishConfirmation) {
        throw new Error('鱼报价回执不匹配');
      }

      return { range: result.range };
    },
    input => ({ mode: 'start', category: 'fish', catchId: input.catchId, firstNumber: null, secondNumber: null }),
    input => {
      if (!/^[A-Za-z0-9_.:-]{1,40}$/.test(input.catchId)) {
        throw new ExposeError('INVALID_INPUT', '鱼编号格式无效');
      }
    }
  ),
  prepare_fish_market_listing: observation<{ catchId: string; unitPrice: number }>(
    '冻结本人这尾鱼的编号、克重、版本、灵晶单价与手续费，取得原确认；不直接挂牌或扣手续费。',
    'market.sell',
    object({ catchId: catchIdentifier, unitPrice: id }),
    object({ ref: text, operationId: text, expiresAt: text, viewJson: text }),
    input => `/交易上架 鱼类 ${input.catchId} ${input.unitPrice}`,
    (data, _input, uid) => {
      const result = parseRobotMarketSell(data, 'start', 'fish', uid);
      const view = result.mode === 'start' ? result.fishConfirmation : undefined;

      if (!view?.confirmationRef || !view.operationId || !view.expiresAt) {
        throw new Error('鱼挂牌预览缺少原引用');
      }

      return { ref: view.confirmationRef, operationId: view.operationId, expiresAt: view.expiresAt, viewJson: JSON.stringify(view) };
    },
    input => ({ mode: 'start', category: 'fish', catchId: input.catchId, firstNumber: input.unitPrice, secondNumber: null }),
    input => {
      if (!/^[A-Za-z0-9_.:-]{1,40}$/.test(input.catchId)) {
        throw new ExposeError('INVALID_INPUT', '鱼编号格式无效');
      }
    }
  ),
  confirm_fish_market_listing: mutation<{ ref: string }>(
    '确认原鱼挂牌引用；服务端按原实例、原单价和费用重验，重试沿同一引用，不重新选鱼或生成新报价。',
    'market.sell',
    object({ ref: { type: 'string', minLength: 1, maxLength: 64 } }),
    object({ viewJson: text }),
    input => `/交易上架 鱼类 确认 ${input.ref}`,
    (data, _input, uid) => {
      const result = parseRobotMarketSell(data, 'confirm', 'fish', uid);

      if (result.mode !== 'confirm') {
        throw new Error('鱼挂牌原回执不匹配');
      }

      return { viewJson: JSON.stringify(result.fishConfirmation) };
    },
    input => ({ mode: 'confirm', reference: input.ref }),
    input => {
      if (!validFishingReference(input.ref, 'z')) {
        throw new ExposeError('INVALID_INPUT', '请使用原鱼挂牌预览完整引用');
      }
    }
  ),
  browse_market: observation<BrowseInput>(
    '分页查询珍宝楼挂单、价格、购买资格和交易额度；数据是当前快照，不能作为后续购买报价的保证。',
    'market.browse',
    object(
      {
        page,
        keyword: { type: 'string', maxLength: 100 },
        category,
        subtype: { type: 'string', maxLength: 100 },
        sort: { type: 'string', enum: ['latest', 'price_asc', 'price_desc', 'grade_asc', 'grade_desc'] }
      },
      ['page', 'keyword', 'category', 'subtype', 'sort']
    ),
    object({
      spiritsCrystal: integer,
      quota: object(fields(integer, 'dailyLimit dailyUsed remaining')),
      pagination,
      items: list(
        object(
          {
            ...commonItem,
            sellerUserId: integer,
            sellerName: text,
            canPurchase: boolean,
            purchaseUnavailableReason: text,
            upgradeHint: text,
            attributesJson: text
          },
          ['purchaseUnavailableReason']
        )
      )
    }),
    input => `/珍宝楼 ${input.page ?? 1}`,
    data => {
      const result = parseRobotMarketBrowse(data, 'browse');

      if (result.view !== 'browse') {
        throw new Error('珍宝楼查询回执不匹配');
      }

      return {
        ...result,
        items: result.items.map(item => ({
          ...item,
          attributesJson: JSON.stringify({ attributes: item.attributes, attributeView: item.attributeView })
        }))
      };
    },
    input => ({
      view: 'browse',
      categoryType: input.category ?? '',
      categorySubtype: input.subtype ?? '',
      keyword: input.keyword ?? '',
      sort: input.sort ?? 'latest',
      page: String(input.page ?? 1)
    })
  ),
  get_my_market_listings: observation<{ page?: number }>(
    '查询本人挂单及锁定状态；服务端会先刷新挂单锁与过期状态。',
    'market.my-listings',
    object({ page }, ['page']),
    object({
      pagination,
      items: list(
        object({ ...commonItem, totalPriceAmount: integer, lockTag: text, status: integer, lockedUntil: text, expiresAt: text, attributesJson: text }, [
          'lockedUntil',
          'expiresAt'
        ])
      )
    }),
    input => `/我的上架 ${input.page ?? 1}`,
    data => {
      const result = parseMyMarketListings(data);

      return {
        ...result,
        items: result.items.map(item => ({
          ...item,
          attributesJson: JSON.stringify({ attributes: item.attributes, attributeView: item.attributeView })
        }))
      };
    },
    input => ({ page: input.page ?? 1 })
  ),
  get_market_credibility: observation(
    '查询当前玩家交易信誉及每日免费下架额度；服务端可能初始化信誉记录。',
    'market.credibility',
    object({}),
    object({
      ...fields(integer, 'baseScore vipBonus monthCardBonus activityScore totalScore threshold dailyFreeCancelLimit maxScore'),
      isAboveThreshold: boolean,
      ...fields(text, 'progressBar statusText')
    }),
    () => '/信誉分',
    parseMarketCredibility
  ),
  get_market_sellable_assets: observation<{ category: MarketCategory; subtype?: string; page?: number }>(
    '查询本人可上架资产、数量和服务端定价范围；资产编号用于后续选择，资格和价格均可能变化。',
    'market.sell',
    object({ category, subtype: { type: 'string', maxLength: 100 }, page }, ['subtype', 'page']),
    object({
      ...fields(integer, 'total currentPage pageSize totalPages'),
      items: list(
        object(
          {
            ...fields(integer, 'userItemId templateId quantity'),
            ...fields(text, 'name category grade realm catchId'),
            weightG: integer,
            currentLowestPrice: integer,
            priceRange,
            attributesJson: text
          },
          ['currentLowestPrice', 'priceRange', 'catchId', 'weightG']
        )
      )
    }),
    input => `/交易上架 ${input.category}`,
    data => {
      const raw = data as Record<string, unknown>;

      if (raw?.mode !== 'list') {
        throw new Error('可上架资产回执不匹配');
      }
      const result = parseBackendMarketSellable(raw);

      return {
        ...result,
        items: result.items.map(item => ({
          ...item,
          attributesJson: JSON.stringify({ attributes: item.attributes, config: item.config })
        }))
      };
    },
    input => ({ mode: 'list', category: input.category, subtype: input.subtype ?? '', page: String(input.page ?? 1) })
  ),
  get_market_listing_price_range: observation<{ category: MarketCategory; userItemId: number }>(
    '查询指定资产的服务端上架价格范围和数量规则，不上架、不扣费；上架前需重新核对当前规则。',
    'market.sell',
    object({ category: legacyCategory, userItemId: id }),
    object({ range: priceRange }),
    input => `/交易上架 ${input.category} ${input.userItemId}`,
    (data, input) => {
      const result = parseRobotMarketSell(data, 'start', input.category);

      if (result.mode !== 'start' || result.message !== undefined || result.listingId !== undefined) {
        throw new Error('上架预览回执不匹配');
      }

      return { range: result.range };
    },
    input => ({ mode: 'start', category: input.category, userItemId: input.userItemId, firstNumber: null, secondNumber: null })
  ),
  create_market_listing: mutation<{ category: MarketCategory; userItemId: number; quantity: number; unitPrice: number }>(
    '按指定数量和灵晶单价上架本人资产；服务端校验资产归属、定价、库存和手续费。固定数量资产必须传 1。',
    'market.sell',
    object({ category: legacyCategory, userItemId: id, quantity: { type: 'integer', minimum: 1, maximum: 2147483647 }, unitPrice: id }),
    object({ listingId: id, message: text, range: priceRange }),
    input => `/交易上架 ${input.category} ${input.userItemId} ${input.quantity} ${input.unitPrice}`,
    (data, input) => {
      const result = parseRobotMarketSell(data, 'start', input.category);

      if (result.mode !== 'start' || !result.listingId || !result.message) {
        throw new Error('上架结算回执不完整');
      }

      publishMarketListing(result.listingId, input.category, input.unitPrice, input.quantity);

      return { listingId: result.listingId, message: result.message, range: result.range };
    },
    input => ({ mode: 'expose', category: input.category, userItemId: input.userItemId, quantity: input.quantity, unitPrice: input.unitPrice })
  ),
  preview_market_purchase: observation<{ listingId: number; quantity: number }>(
    '预览指定挂单和数量的当前报价；不会购买或扣款。报价是快照，后续结算需服务端锁内核对原报价。',
    'market.purchase',
    object({ listingId: id, quantity: { type: 'integer', minimum: 1, maximum: 2147483647 } }),
    object({
      preview: object({
        ...fields(integer, 'listingId quantity totalPrice'),
        ...fields(text, 'itemName currencyName overpriceWarning'),
        shouldConfirm: boolean
      })
    }),
    input => `/选购 ${input.listingId} ${input.quantity}`,
    (data, input) => {
      const result = parseRobotMarketPurchase(data);

      if (
        !('preview' in result) ||
        result.preview.listingId !== input.listingId ||
        result.preview.quantity !== input.quantity ||
        result.preview.totalPrice < 0
      ) {
        throw new Error('交易预览回执不匹配');
      }

      return result;
    },
    input => ({ listingId: input.listingId, quantity: input.quantity, confirmed: false, previewOnly: true })
  ),
  prepare_market_purchase: mutation<{ listingId: number; quantity: number }>(
    '获取指定挂单的原报价及确认引用；不购买。确认时核对原价格和商品，引用有效期与返回时间一致，跨消息重试使用同一引用。',
    'market.purchase',
    object({ listingId: id, quantity: { type: 'integer', minimum: 1, maximum: 2147483647 } }),
    object({
      preview: object({
        ...fields(integer, 'listingId quantity totalPrice'),
        ...fields(text, 'itemName currencyName overpriceWarning'),
        shouldConfirm: boolean
      }),
      reference: confirmationReferenceSchema,
      expiresAt: text
    }),
    input => `/选购 ${input.listingId} ${input.quantity}`,
    (data, input) => {
      const parsed = parseRobotMarketPurchase(data);
      const row = data as { reference?: unknown; expiresAt?: unknown };

      if (
        !('preview' in parsed) ||
        parsed.preview.listingId !== input.listingId ||
        parsed.preview.quantity !== input.quantity ||
        parsed.preview.totalPrice < 0 ||
        typeof row.reference !== 'string' ||
        typeof row.expiresAt !== 'string' ||
        !Number.isFinite(Date.parse(row.expiresAt))
      ) {
        throw new Error('购买引用预览回执不完整');
      }
      validateConfirmationReference(row.reference, 'm');

      return { ...parsed, reference: row.reference, expiresAt: row.expiresAt };
    },
    input => ({ listingId: input.listingId, quantity: input.quantity, referencePreview: true })
  ),
  confirm_market_purchase: mutation<{ reference: string }>(
    '确认原珍宝楼购买引用；服务端锁内核对原商品和报价，原引用重试返回同一事务回执。以结果明细判断实际购买或系统收回。',
    'market.purchase',
    object({ reference: confirmationReferenceSchema }),
    object({
      reference: confirmationReferenceSchema,
      result: object(
        {
          listingId: id,
          quantity: integer,
          totalPrice: integer,
          systemReclaimed: boolean,
          message: text,
          lines: list(
            object({ ...fields(integer, 'listingId sellerUserId quantity unitPriceAmount totalPrice'), systemReclaimed: boolean }, ['systemReclaimed'])
          )
        },
        ['quantity', 'totalPrice', 'systemReclaimed', 'lines']
      )
    }),
    () => '/选购',
    (data, input) => {
      const row = data as { reference?: unknown; result?: { listingId?: unknown; message?: unknown } } | null;

      if (
        row?.reference !== input.reference ||
        !Number.isSafeInteger(row.result?.listingId) ||
        Number(row.result?.listingId) < 1 ||
        typeof row.result?.message !== 'string'
      ) {
        throw new Error('市场购买结算回执不完整');
      }

      return row;
    },
    input => ({ reference: input.reference }),
    input => validateConfirmationReference(input.reference, 'm')
  ),
  get_market_records: observation<{ page?: number; mode?: 'all' | 'buy' | 'sell' }>(
    '分页查询本人买入或卖出的交易记录，保留实际数量、单价、手续费和卖家到账。',
    'market.records',
    object({ page, mode: { type: 'string', enum: ['all', 'buy', 'sell'] } }, ['page', 'mode']),
    object({
      ...fields(integer, 'total currentPage totalPages'),
      rows: list(
        object(
          {
            ...fields(integer, 'id listingId sellerUserId quantity unitPriceAmount totalPriceAmount feeAmount sellerReceivedAmount'),
            ...fields(text, 'role itemCategory itemCategoryLabel itemName currencyCode currencyName createdAt'),
            sellerName: text
          },
          ['sellerName']
        )
      )
    }),
    input => `/我的交易记录 ${input.mode === 'buy' ? '买 ' : input.mode === 'sell' ? '卖 ' : ''}${input.page ?? 1}`,
    data => {
      const result = parseBackendMarketTrades(data);

      return { ...result, rows: result.rows.map(row => ({ ...row, createdAt: row.created_at.toISOString(), sellerName: row.seller?.name })) };
    },
    input => ({ mode: input.mode ?? 'all', page: String(input.page ?? 1) })
  ),
  cancel_market_listing: mutation<{ listingId: number }>(
    '下架本人指定挂单；服务端校验所有权和锁定状态，手续费等结果以回执为准。',
    'market.cancel',
    object({ listingId: id }),
    object({ message: text }),
    input => `/交易下架 ${input.listingId}`,
    parseRobotMarketMessage
  )
};
