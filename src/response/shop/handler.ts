import { checkEncounterAfterPanel } from '@src/response/onlineEncounter/afterPanel';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { loadFinalBusiness } from '@src/response/finalBusiness';
import { errorBubble } from '@src/response/presentation';
import { useEvent } from 'alemonjs';
import { appendShopSearch, buildShopBrowseCommand, createShopCategoryFooter, parseShopBrowseCommand } from './filters';
import { measureTransportStageSync } from '@src/utils/transportTiming';
import { useMessage } from '@src/utils/useMessage';
import { decodeShopData } from '@src/api/bot/companion-shop-queries';
import { BackendAPIError } from '@src/api';
import { isShopPurchaseReference, parseShopPurchaseOverview, parseShopPurchaseReferenceResult } from '@src/api/bot/interaction-overview';
/**
 * 通用商店 handler 工厂
 * 生成可直接作为路由 handler 使用的 onResponse 回调
 * 为商店定规矩。
 *
 * 排序规则： 限购周期 > 境界限制 -> 解锁条件 > 权重
 *
 */
import { toCurrencyName } from '@src/constants';
import { displayCurrencyText } from '@src/constants/currency';
import type { ShopListProductItem } from '@src/api/schemas/companion-shop-query';
import { SHOP_META } from '@src/response/shop/meta';
import { selects } from '@src/response/config';
import { appendCurrencyCardToMd } from '@src/utils/currencyCardHelper';
import { addOptions, createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse } from 'alemonjs';
/** 情绪型商品购买后的氛围文本（道侣商店专属，无战力影响） */
const EMOTIONAL_ITEM_TEXT: Record<string, string> = {
  同心结: '两心相系，此结虽小，情意绵长。',
  三生缘: '三世之约，一缕红线，牵引无尽。',
  素心绢帕: '素帕轻柔，藏于袖间，心意已达。',
  灵溪玉佩: '玉润如水，随身守护，仙缘渐深。',
  静心竹笺: '竹笺清香，字迹未落，情已先到。',
  同心锁: '锁住流年，共守此心，岁月静好。',
  红线: '红线千里，命中注定，缘起于此。'
};

/**
 * 为情绪型商品（道侣商店）构建购买氛围文本
 * 仅作展示，不影响任何数值
 */
const buildEmotionalPurchaseText = (shopCode: string, itemName: string): string | undefined => {
  if (shopCode !== 'DAOLV') {
    return undefined;
  }

  return EMOTIONAL_ITEM_TEXT[itemName] ?? '此物轻巧，却承载着一份难以言说的心意。';
};

/** 商品类别 → 详情指令参数 */
const CATEGORY_CMD_MAP: Record<string, string> = {
  item: '物品',
  equipment: '装备',
  skill_book: '功法'
};

const getItemDetailCommand = (item: ShopListProductItem) => {
  if (item.category === 'soul_artifact' && item.itemId) {
    return `/图鉴详情 本命 ${item.itemId}`;
  }
  const categoryCN = CATEGORY_CMD_MAP[item.category];

  if (!categoryCN || !item.itemId) {
    return undefined;
  }

  return `/物品详情 ${categoryCN} ${item.itemId}`;
};

/** 商店头部导航（所有商店共享） */
const SHOP_HEADER_BASE = [
  { label: '万宝楼', command: '/商店 万宝楼' },
  { label: '签到', command: '/商店 签到' },
  { label: '积分', command: '/商店 积分' },
  { label: '道侣', command: '/商店 道侣' },
  { label: '神奇', command: '/商店 神奇' },
  { label: '声望', command: '/商店 声望' },
  { label: '渔市', command: '/商店 渔市' }
];

const SHOP_CODE_MAP: Record<string, string> = {
  万宝楼: 'WANBAOLOU',
  签到: 'CHECKIN',
  签到商店: 'CHECKIN',
  积分: 'TOWER_SCORE',
  积分商店: 'TOWER_SCORE',
  道侣: 'DAOLV',
  道侣商店: 'DAOLV',
  神奇: 'SHENQI',
  神奇商店: 'SHENQI',
  声望: 'REPUTATION',
  声望商店: 'REPUTATION',
  渔市: 'FISHING'
};

type ShopAccessState = {
  visibleShopCodes: string[];
  deniedReason: string | null;
  shopRaidBan: boolean;
  shopRaidBanUntil: string | null;
};

const getShopHeader = (access: ShopAccessState, selection: ReturnType<typeof parseShopBrowseCommand>) => SHOP_HEADER_BASE.flatMap(item => {
    const shopCode = SHOP_CODE_MAP[item.command.slice('/商店 '.length)];

    if (shopCode !== 'FISHING' && !access.visibleShopCodes.includes(shopCode)) {
      return [];
    }
    const changingFishingShop = (shopCode === 'FISHING') !== (selection.shopCode === 'FISHING');

    return [
      {
        ...item,
        selected: selection.shopCode === shopCode,
        autoEnter: false,
        command: buildShopBrowseCommand(selection, {
          shopCode,
          currencyCode: undefined,
          filters: { ...selection.filters, sort: undefined },
          ...(changingFishingShop ? { categoryLabel: '全部', secondaryLabel: undefined } : {})
        })
      }
    ];
  });

// ==================== 列表 handler ====================

const formatItem = (item: ShopListProductItem) => {
  const actualPrice = item.discountPriceAmount ?? item.priceAmount;
  let price = `${actualPrice} ${item.priceCurrencyName}`;

  if (actualPrice < item.priceAmount) {
    price += `（原价${item.priceAmount}，${item.discountLabel ?? '优惠价'}）`;
  }

  if (item.secondaryPriceAmount && item.secondaryPriceCurrencyName) {
    price += ` + ${item.secondaryPriceAmount} ${item.secondaryPriceCurrencyName}`;
  }

  const limitText = item.limit === -1 ? '不限购' : `限${item.limit}份 · 剩余${item.remaining}份`;
  const periodText = item.limit > 0 ? `${item.limitPeriodCN}` : '';
  const lockText = item.unlocked ? '' : `状态：🔒${item.lockReason ?? '未解锁'}`;

  return {
    limitText,
    periodText,
    lockText,
    price
  };
};

const appendShopOffer = (quote: ReturnType<typeof Format.createMarkdown>, item: ShopListProductItem, raidBanned: boolean) => {
  const soldOut = item.limit > 0 && item.remaining === 0;
  const { limitText, periodText, lockText, price } = formatItem(item);
  const detailCommand = getItemDetailCommand(item);
  const shopBtns: { label: string; command: string }[] = [];

  // A raid ban already explains itself in the page banner and the row lock text;
  // keep the buy button off so the player cannot walk into the rejection.
  const blocked = raidBanned && item.shopCode === 'WANBAOLOU';

  if (item.unlocked && !soldOut && !blocked) {
    const buyCmd = SHOP_META[item.shopCode]?.buyCmd ?? '购买';

    shopBtns.push({ label: '购买', command: `/${buyCmd} ${item.productId}` });
  }
  if (detailCommand) {
    shopBtns.push({ label: '详情', command: detailCommand });
  }

  const lines = [...(!item.unlocked ? [lockText] : blocked ? ['状态：万宝楼暂禁购买'] : []), `价格：${price}`, `限购：${periodText}${limitText}`];

  if (soldOut) {
    lines.push(
      ({ 每日: '今日已兑完', 每周: '本周已兑完', 每月: '本月已兑完', 终身: '终身额度已用完' } as Record<string, string>)[item.limitPeriodCN] ?? '当前额度已用完'
    );
  }
  if (item.category === 'soul_artifact' && item.limit > 0) {
    const reset = ({ 每周: '每周一00:00重置', 每月: '每月1日00:00重置' } as Record<string, string>)[item.limitPeriodCN];

    if (reset) {
      lines.push(`${reset}（北京时间）`);
    }
  }
  if (item.shopCode !== 'CHECKIN' && item.category === 'item' && (item.itemId === 38 || item.itemId === 39)) {
    shopBtns.push({ label: '查看签到兑换', command: `/商店 签到 搜索 ${item.itemId === 38 ? '精力丹' : '元力丹'}` });
  }
  quote.absorb(createQuoteMarkdown(lines));
  if (shopBtns.length > 0) {
    addOptions(
      quote,
      shopBtns.map(button => ({ ...button, autoEnter: false }))
    );
  } else {
    quote.addNewline();
  }
};

/**
 * 创建商店列表路由 handler
 * @param shopCode 商店代号，如 'CHECKIN' | 'SHENQI' | 'WANBAOLOU' 等；不传则支持 /商店 [分类] [页码]
 */
export const createShopListHandler = (shopCode?: string) => {
  return onResponse(selects, async e => {
    const [, next] = useEvent();
    const [message] = useMessage();
    const bid = e?.UserId;

    const text = e.MessageText?.trim() ?? '';
    const parsed = parseShopBrowseCommand(text, shopCode);

    if (parsed.spiritPetMarketOnly) {
      await message.send(
        errorBubble({
          isPrivate: e.isPrivate ?? false,
          bid,
          title: '商店',
          reason: '灵宠交易请前往珍宝楼。',
          footer: [
            { label: '珍宝楼 · 灵宠', command: '/珍宝楼 筛选 灵宠' },
            { label: '返回商店', command: buildShopBrowseCommand(parsed) }
          ]
        })
      );

      return;
    }
    const activeShopCode = parsed.shopCode;
    const page = parsed.page;
    const currencyCode = parsed.currencyCode;
    const back = { label: '返回商店', command: '/商店 1', autoEnter: false };
    const recovery = (reason: string) => {
      const search = Boolean(parsed.filters.keyword) || reason.includes('搜索已失效');
      const command = search
        ? buildShopBrowseCommand(parsed, { searchReference: undefined }).replace(/ 1$/, ' 搜索 ')
        : buildShopBrowseCommand(parsed, {}, page);

      return [{ label: search ? '重新搜索' : '刷新本页', command, autoEnter: false }, back];
    };
    const failure = adviceRenderer(async reply => {
      const expired = reply.text.includes('搜索已失效');
      const content = Format.createMarkdown()
        .addText(expired ? '状态：搜索已失效' : '状态：加载失败')
        .addNewline()
        .addText(reply.text);

      appendMiddlewareAdvice(content, reply.advice);
      await message.send(
        FormatGui({
          isPrivate: e.isPrivate ?? false,
          bid,
          title: '商店',
          content,
          footer: [...reply.buttons, ...recovery(reply.text)]
        })
      );
    });
    let shopQuery: ReturnType<typeof decodeShopData>;

    try {
      const business = await runRobotBusiness(
        e,
        'shops.list',
        {
          page,
          shopCode: activeShopCode,
          currencyCode,
          ...(!parsed.error && parsed.searchReference ? { searchReference: parsed.searchReference } : {}),
          ...(!parsed.error && Object.values(parsed.filters).some(value => value !== undefined) ? { filters: parsed.filters } : {})
        },
        value => decodeShopData(value as Record<string, unknown>),
        next,
        failure,
        undefined,
        async error => {
          await failure({ title: '', heading: '', text: getCommandBusinessErrorMessage(error) ?? '商店暂不可用，请稍后刷新。', buttons: [], advice: [] });

          return true;
        }
      );

      if (business.handled) {
        return;
      }
      shopQuery = business.data;
    } catch {
      await failure({ title: '', heading: '', text: '商店暂不可用，请稍后刷新。', buttons: [], advice: [] });

      return;
    }
    const response = measureTransportStageSync(
      'response.build',
      () => {
        const access = shopQuery.access;
        const searching = Boolean(parsed.filters.keyword ?? parsed.searchReference);
        const selection = { ...parsed, searchReference: searching ? shopQuery.searchReference : undefined };
        const renderCurrency = (md: ReturnType<typeof Format.createMarkdown>) => {
          appendCurrencyCardToMd(md, shopQuery.currencies);
          if (!access.deniedReason) {
            const category = [parsed.categoryLabel, parsed.secondaryLabel].filter(Boolean).join(' · ');
            const filters = [category];

            if (parsed.filters.availableOnly) {
              filters.push('仅可购');
            }
            if (parsed.filters.sort) {
              filters.push(parsed.filters.sort === 'price_asc' ? '价格升序' : '价格降序');
            }

            md.addText('筛选：' + filters.join(' · ')).addNewline();
            appendShopSearch(md, parsed);
            if (searching && !selection.searchReference) {
              md.addText('搜索续查暂不可用，请重新输入关键词。').addNewline();
            }
          }
        };
        const shopHeader = getShopHeader(access, selection);

        const categoryFooter = createShopCategoryFooter(selection).map(action => ({ ...action, autoEnter: false as const }));
        const accessDeniedReason = access.deniedReason;
        const footer = [categoryFooter, [back]];
        const meta = activeShopCode ? SHOP_META[activeShopCode] : undefined;

        let title = meta?.name ?? '商店';

        if (currencyCode) {
          title = `${title}（${toCurrencyName(currencyCode)}）`;
        } else if (!activeShopCode) {
          title = '商店（全部）';
        }

        if (accessDeniedReason) {
          const md = Format.createMarkdown();

          md.addText('状态：暂不可用').addNewline().addText(accessDeniedReason).addNewline();
          renderCurrency(md);

          return FormatGui({
            isPrivate: e.isPrivate ?? false,
            bid,
            title,
            header: shopHeader,
            content: md,
            footer: [back]
          });
        }

        const result = shopQuery.result;

        if (parsed.error || result.data.length === 0) {
          const emptyMd = Format.createMarkdown();

          const stale = !parsed.error && result.pagination.total > 0 && page > result.pagination.totalPages;
          const empty = Object.values(parsed.filters).some(Boolean) || currencyCode || searching ? '没有符合条件的商品' : '暂无商品';

          emptyMd.addText('状态：' + (parsed.error ?? (stale ? '本页已失效，请查看末页' : empty))).addNewline();
          renderCurrency(emptyMd);
          if (stale && (!searching || selection.searchReference)) {
            footer[1].unshift({ label: '查看末页', command: buildShopBrowseCommand(selection, {}, result.pagination.totalPages), autoEnter: false });
          }

          return FormatGui({
            isPrivate: e.isPrivate ?? false,
            bid,
            title,
            header: shopHeader,
            content: emptyMd,
            footer
          });
        }

        const contentMd = Format.createMarkdown();

        contentMd.addText(`状态：共 ${result.pagination.total} 件商品`).addNewline();
        // 货币概览
        renderCurrency(contentMd);

        // 劫车禁购：先说明原因和恢复时刻，再列商品，避免玩家点到购买才知道
        const raidBanned = access.shopRaidBan;

        if (raidBanned && access.shopRaidBanUntil) {
          contentMd.addText(`昨日参与劫车，${access.shopRaidBanUntil} 前无法在万宝楼购买。`);
          contentMd.addNewline();
        }

        // 商品列表
        result.data.forEach(item => {
          const typeTag = item.typeLabel ? `【${item.typeLabel}】` : '';
          const quote = Format.createMarkdown().addBold(`【${item.productId}】${typeTag}${item.name} ×${item.quantity}`);

          quote.addNewline();
          appendShopOffer(quote, item, raidBanned);
          contentMd.addBlockquote(quote);
        });

        const pageCmd = buildShopBrowseCommand(selection, {}, '{page}');

        return FormatGui({
          isPrivate: e.isPrivate ?? false,
          bid,
          title,
          header: shopHeader,
          content: contentMd,
          footer,
          nav:
            !searching || selection.searchReference
              ? {
                  current: result.pagination.currentPage,
                  total: result.pagination.totalPages,
                  command: pageCmd,
                  autoEnter: false
                }
              : undefined
        });
      },
      e
    );

    if (response) {
      const sent = message.send(response);

      if (shopCode === undefined && !parsed.error && !shopQuery.access.deniedReason) {
        await checkEncounterAfterPanel(e, 'shop', message, sent);
      } else {
        void sent;
      }
    }
  });
};

// ==================== 购买 handler ====================

/**
 * 统一商店购买 handler
 * 指令格式：/购买 <商品编号> [数量]
 * 商品编号全局唯一，自动根据 product.shopCode 识别所属商店
 */
export const shopBuyHandler = onResponse(selects, async e => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const fallbackTitle = '商店';
  const back = { label: '返回商店', command: '/商店', autoEnter: false };
  const feedback = async (reason: string, shopCode?: string) => {
    const pending = /未确认|待核对|响应不完整|服务暂时不可用|超时|内部错误|购买失败/.test(reason);
    const state = pending
      ? '结果待核对'
      : /余额不足|灵鳞钱不足/.test(reason)
        ? '余额不足'
        : /已售罄|额度已用完/.test(reason)
          ? '已售罄'
          : /未解锁|需达到|请先完成|需鱼塘|需拥有/.test(reason)
            ? '未解锁'
            : '购买未完成';
    const detail = pending ? '请先核对货币余额和储物袋，避免重复购买。' : displayCurrencyText(reason);
    const meta = shopCode ? SHOP_META[shopCode] : undefined;
    const footer = [
      ...(pending ? [{ label: '查看储物袋', command: '/储物袋', autoEnter: false }] : []),
      ...(meta ? [{ ...back, command: '/' + meta.listCmd }] : [back])
    ];

    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: meta?.name ?? fallbackTitle,
        content: Format.createMarkdown()
          .addText('状态：' + state)
          .addNewline()
          .addText(detail),
        footer
      })
    );
  };
  const purchase = <T>(args: Record<string, unknown>, decode: (value: unknown) => T) => runRobotBusiness(
      e,
      'shops.purchase',
      { ...args, display: true },
      decode,
      next,
      reply => feedback(reply.text, reply.heading),
      undefined,
      async error => {
        await feedback(getCommandBusinessErrorMessage(error) ?? '购买结果未确认');

        return true;
      }
    );
  const command = e.MessageText?.trim() ?? '';
  const referenceCommand = /^(?:[!！/#＃]\s*)?购买\s+确认(?:\s+(.*))?$/.exec(command);

  if (referenceCommand) {
    const reference = referenceCommand[1];

    if (!isShopPurchaseReference(reference) || [...command].length > 80) {
      await feedback('购买引用无效，请重新查看商品。');

      return;
    }
    const business = await purchase({ mode: 'reference', reference }, data => parseShopPurchaseReferenceResult(data, reference));

    if (business.handled) {
      return;
    }
    const result = business.data;

    if (!result) {
      await feedback('购买结果未确认');

      return;
    }
    const openedCave = Boolean(result.plotSummary);
    const meta = result.shopCode ? SHOP_META[result.shopCode] : undefined;
    const content = Format.createMarkdown().addText('状态：购买成功').addNewline();

    content.addText('商品：' + result.name + (result.productId ? ' #' + result.productId : '')).addNewline();
    content.addText(`购买数量：${result.buyCount} 份`).addNewline();
    content.addText(openedCave ? `已开垦灵田 ${result.plotSummary}` : `获得×${result.granted}`).addNewline();
    content.addText('实付：' + displayCurrencyText(result.paid));
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: openedCave ? '万宝楼 · 开垦灵田' : (meta?.name ?? fallbackTitle),
        content,
        footer: [...(openedCave ? [{ label: '返回灵田', command: '/我的灵田' }] : []), { ...back, command: meta ? '/' + meta.listCmd : back.command }]
      })
    );

    return;
  }
  const match = command.match(/(\d+)(?:\s+(\d+))?(\s+确认)?$/);

  if (!match) {
    const business = await loadFinalBusiness(e, next, 'shops.purchase', { mode: 'usage' }, value => value);

    if (business.handled) {
      return;
    }
    const content = Format.createMarkdown();

    content.addText('格式：购买 商品编号 数量');
    content.addNewline();
    content.addText('示例：购买 301（购买1个）或 购买 301 10（购买10个）');
    await message.send(FormatGui({ isPrivate, bid, title: fallbackTitle, content, footer: [back] }));

    return;
  }
  const productId = Number(match[1]);
  const count = match[2] ? Number(match[2]) : 1;
  const confirmed = Boolean(match[3]);
  let overview;

  try {
    const business = await purchase({ productId, count, confirmed }, parseShopPurchaseOverview);

    if (business.handled) {
      return;
    }
    overview = business.data;
  } catch {
    await feedback('购买结果未确认');

    return;
  }
  const preview = overview.preview;
  const meta = SHOP_META[preview.shopCode];
  const shopName = meta?.name ?? fallbackTitle;
  const alternative = overview.checkinAlternative;
  const appendAlternative = (content: ReturnType<typeof Format.createMarkdown>, settled: boolean) => {
    if (!alternative) {
      return;
    }
    content.addBlockquote(
      createQuoteMarkdown(
        [`${settled ? '下次补给也可选择' : '也可选择'}：${alternative.name} ×${alternative.granted}，${displayCurrencyText(alternative.paid)}（1份）`],
        [{ label: '查看签到兑换', command: '/商店 签到' }]
      )
    );
  };

  if (isShopPurchaseReference(overview.reference) || (preview.needsConfirmation && !confirmed)) {
    const confirmCmd = overview.reference ? `/购买 确认 ${overview.reference}` : `/${meta?.buyCmd ?? '购买'} ${productId}${count > 1 ? ` ${count}` : ''} 确认`;
    const content = Format.createMarkdown();

    content.addText('状态：待确认购买').addNewline();
    content.addText(`商品：${preview.name} #${preview.productId}`).addNewline();
    content.addText(`购买数量：${preview.buyCount} 份`).addNewline();
    if (preview.display) {
      content.addText('折后单价：' + displayCurrencyText(preview.display.unitPrice)).addNewline();
      content.addText('余额：' + displayCurrencyText(preview.display.balance)).addNewline();
      content.addText('限购：' + preview.display.limit).addNewline();
    }

    content.addText(
      preview.plotIndices?.length
        ? `将开垦 ${preview.plotIndices.join('、')} 号灵田，共 ${preview.granted} 块，合计 ${displayCurrencyText(preview.paid)}`
        : `获得：×${preview.granted}；合计：${displayCurrencyText(preview.paid)}`
    );
    content.addNewline();
    appendAlternative(content, false);
    void message.send(
      FormatGui({
        isPrivate: e.isPrivate ?? false,
        bid,
        title: shopName,
        content,
        footer: [
          { label: preview.plotIndices?.length ? '确认购买并开垦' : '确认购买', command: confirmCmd, autoEnter: false },
          {
            label: preview.plotIndices?.length ? '取消并返回灵田' : '取消并返回商店',
            command: preview.plotIndices?.length ? '/我的灵田' : `/${meta?.listCmd ?? '商店'}`
          }
        ]
      })
    );

    return;
  }
  try {
    if (overview.purchaseError) {
      throw new BackendAPIError(overview.purchaseError);
    }
    const result = overview.result;

    if (!result) {
      throw new Error('商店结算响应不完整');
    }
    const content = Format.createMarkdown();

    content.addText('状态：购买成功').addNewline();
    content.addText(`商品：${result.name} #${preview.productId}`).addNewline();
    content.addText(`购买数量：${result.buyCount} 份`).addNewline();
    content.addText(`支付：${displayCurrencyText(result.paid)}，获得×${result.granted}`);
    appendAlternative(content, true);
    const emotionalText = buildEmotionalPurchaseText(preview.shopCode, result.name);

    if (emotionalText) {
      content.addNewline();
      content.addBlockquote(Format.createMarkdown().addText(emotionalText));
    }
    await message.send(FormatGui({ isPrivate, bid, title: shopName, content, footer: [{ ...back, command: '/' + (meta?.listCmd ?? '商店') }] }));
  } catch (error) {
    await feedback(error instanceof BackendAPIError ? error.message : '购买结果未确认', preview.shopCode);
  }
});
