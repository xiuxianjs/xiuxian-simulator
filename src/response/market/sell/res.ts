import { trackStage } from '@src/response/mwFeatureTrack';
import { saleRef, saleView, saleStatus, saleBack, listings } from '../saleView';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { marketRecoveryTips } from '@src/response/marketRecovery';
import { publishMarketListing } from '@src/expose/market-events';
import { useMessage } from '@src/utils/useMessage';
import { DEFAULT_PAGE, EMPTY_STRING, MIN_PAGE } from '@src/constants';
import { isUnifiedItemCategory, type MarketCategoryKey } from '@src/constants/marketCategories';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotMarketSell } from '@src/api/bot/market-sell-query';
import { selects } from '@src/response/config';
import {
  getMarketSecondaryCategoryKey,
  isMarketSecondaryParentLabel,
  isMarketSellPrimaryLabel,
  MARKET_PRIMARY_CATEGORY_KEYS,
  MARKET_SECONDARY_CATEGORY_LABELS
} from '@src/response/market/categories';
import type { GuiButton } from '@src/utils/messageHelper';
import { addOptions, FormatGui } from '@src/utils/messageHelper';
import { Format, ResultCode, logger, onResponse, useEvent } from 'alemonjs';
import { handleFishingMarketSell } from '@src/response/fishing/marketSell';
import { spiritPetSell } from '@src/response/market/spiritPetSell';

/**
 * 交易上架指令
 * - /交易上架：选择分类
 * - /交易上架 道具 丹药：查看该分类第1页
 * - /交易上架 道具 丹药2：查看该分类第2页（分类后不加空格的数字为页码）
 * - /交易上架 道具 丹药 36：显示提示，要求补齐数量与单价
 * - /交易上架 道具 丹药 36 2 100：预览数量2 单价100的上架费用（装备/功法数量固定为1，只传单价即可）
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const text = (e.MessageText ?? EMPTY_STRING).trim();
  const [, next] = useEvent();

  const confirmation = /^(?:[/!！#＃])?交易上架\s+确认(?:\s+(.*))?$/.exec(text);

  const sendFailure = async (
    text: string,
    footer?: GuiButton[],
    advice: Parameters<typeof appendMiddlewareAdvice>[1] = marketRecoveryTips('market.sell', text),
    refresh?: string
  ) => {
    const md = Format.createMarkdown()
      .addText('状态：' + saleStatus(text))
      .addNewline()
      .addText(text);

    appendMiddlewareAdvice(md, advice);
    if (refresh) {
      footer = [
        { label: '刷新本页', command: refresh },
        ...(footer ?? []).filter(item => item.command !== refresh && item.command !== '/交易上架'),
        { label: '返回分类', command: '/交易上架' }
      ];
    }
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '交易上架',
        content: md,
        footer: [...(footer ?? []), ...(!footer?.some(b => b.command === listings.command) ? [listings] : []), saleBack]
      })
    );
  };
  const feedback = adviceRenderer(async reply => {
    await sendFailure(reply.text, reply.buttons, reply.advice?.length ? reply.advice : undefined);
  });
  const handleError = async (error: unknown) => {
    const reason = getCommandBusinessErrorMessage(error);

    if (reason === undefined) {
      return false;
    }
    await sendFailure(reason);

    return true;
  };
  const pendingListing = () => sendFailure('上架结果待核对，请先查看我的上架和交易记录，避免重复提交。', [listings, { label: '交易记录', command: '/我的交易记录' }]);

  if (confirmation) {
    const ref = confirmation[1] ?? '';

    if (!saleRef.test(ref)) {
      await sendFailure('确认编号无效，请重新预览。');

      return;
    }
    try {
      const result = await runRobotBusiness(
        e,
        'market.sell',
        { mode: 'sale-confirm', reference: ref },
        value => saleView(e, value, true),
        next,
        feedback,
        undefined,
        handleError
      );

      if (!result.handled) {
        trackStage(e, '珍宝楼普通上架确认成功');
        await message.send(result.data);
      }
    } catch {
      await pendingListing();
    }

    return;
  }
  const spiritPet = /^(?:[/!！#＃])?交易上架\s+灵宠(?:\s+(.*))?$/.exec(text);

  if (spiritPet) {
    await spiritPetSell(e, next, spiritPet[1]?.trim().split(/\s+/) ?? []);

    return;
  }
  if (await handleFishingMarketSell(e, next)) {
    return;
  }

  type Parsed =
    | { kind: 'choose' }
    | { kind: 'list'; categoryCN: string; categoryKey: MarketCategoryKey; page: number }
    | { kind: 'start'; categoryCN: string; categoryKey: MarketCategoryKey; userItemId: number; quantity?: number; unitPrice?: number };

  /**
   * 构建"交易上架"分类选择按钮
   * 原布局：第一行[道具][材料]，第二行[装备][天工]，第三行[功法][本命]，如有二级则第四行为二级按钮
   */
  const createSellCategoryButtons = (primaryCategory?: '道具' | '材料'): GuiButton[][] => {
    const rows: GuiButton[][] = [
      [
        { label: '道具', command: '/交易上架 道具' },
        { label: '材料', command: '/交易上架 材料' }
      ],
      [
        { label: '装备', command: '/交易上架 装备' },
        { label: '天工', command: '/交易上架 天工' }
      ],
      [
        { label: '功法', command: '/交易上架 功法' },
        { label: '本命', command: '/交易上架 本命' },
        { label: '鱼类', command: '/交易上架 鱼类', autoEnter: false }
      ],
      [{ label: '灵宠', command: '/交易上架 灵宠' }]
    ];

    if (primaryCategory) {
      rows.push(
        MARKET_SECONDARY_CATEGORY_LABELS[primaryCategory].map(category => ({
          label: category,
          command: `/交易上架 ${primaryCategory} ${category}`
        }))
      );
    }

    return rows;
  };

  /**
   * 构建"交易上架"分类切换按钮
   */
  const createSellPageButtons = (categoryCN: string): GuiButton[][] => {
    if (categoryCN.startsWith('道具')) {
      return createSellCategoryButtons('道具');
    }
    if (categoryCN.startsWith('材料')) {
      return createSellCategoryButtons('材料');
    }

    return createSellCategoryButtons();
  };

  /**
   * 解析交易上架指令
   */
  const parseCommand = (msg: string): Parsed | null => {
    const args = msg.replace(/^(!|！|\/|#|＃)?交易上架\s*/, EMPTY_STRING).trim();

    if (!args) {
      return { kind: 'choose' };
    }

    const parts = args.split(/\s+/).filter(Boolean);
    const first = parts[0] ?? EMPTY_STRING;

    const primaryMatch = first.match(/^(.+?)(\d+)?$/);

    if (!primaryMatch || !isMarketSellPrimaryLabel(primaryMatch[1])) {
      return null;
    }

    const primaryCategory = primaryMatch[1];
    const primaryPage = primaryMatch[2] ? Math.max(MIN_PAGE, Number(primaryMatch[2])) : DEFAULT_PAGE;
    const rest = parts.slice(1);

    if (isMarketSecondaryParentLabel(primaryCategory)) {
      if (rest.length === 0) {
        return {
          kind: 'list',
          categoryCN: primaryCategory,
          categoryKey: MARKET_PRIMARY_CATEGORY_KEYS[primaryCategory] as MarketCategoryKey,
          page: primaryPage
        };
      }

      const second = rest[0] ?? EMPTY_STRING;

      if (/^\d+$/.test(second)) {
        const extraNums = rest
          .slice(1)
          .filter(s => /^\d+$/.test(s))
          .map(Number);

        return {
          kind: 'start',
          categoryCN: primaryCategory,
          categoryKey: MARKET_PRIMARY_CATEGORY_KEYS[primaryCategory] as MarketCategoryKey,
          userItemId: Number(second),
          quantity: extraNums[0],
          unitPrice: extraNums[1]
        };
      }

      const secondaryPattern = MARKET_SECONDARY_CATEGORY_LABELS[primaryCategory].join('|');
      const secondaryMatch = second.match(new RegExp(`^(${secondaryPattern})(\\d+)?$`));

      if (!secondaryMatch) {
        return null;
      }

      const secondaryCategory = secondaryMatch[1];
      const page = secondaryMatch[2] ? Math.max(MIN_PAGE, Number(secondaryMatch[2])) : DEFAULT_PAGE;
      const categoryKey = getMarketSecondaryCategoryKey(primaryCategory, secondaryCategory);

      if (!categoryKey) {
        return null;
      }

      if (rest.length === 1) {
        return { kind: 'list', categoryCN: `${primaryCategory} ${secondaryCategory}`, categoryKey, page };
      }

      if (rest.length >= 2 && /^\d+$/.test(rest[1])) {
        const extraNums = rest
          .slice(2)
          .filter(s => /^\d+$/.test(s))
          .map(Number);

        return {
          kind: 'start',
          categoryCN: `${primaryCategory} ${secondaryCategory}`,
          categoryKey,
          userItemId: Number(rest[1]),
          quantity: extraNums[0],
          unitPrice: extraNums[1]
        };
      }

      return null;
    }

    const categoryKey = MARKET_PRIMARY_CATEGORY_KEYS[primaryCategory] as MarketCategoryKey;

    if (rest.length === 0) {
      return { kind: 'list', categoryCN: primaryCategory, categoryKey, page: primaryPage };
    }

    if (rest.length >= 1 && /^\d+$/.test(rest[0])) {
      const extraNums = rest
        .slice(1)
        .filter(s => /^\d+$/.test(s))
        .map(Number);

      return {
        kind: 'start',
        categoryCN: primaryCategory,
        categoryKey,
        userItemId: Number(rest[0]),
        quantity: extraNums[0],
        unitPrice: extraNums[1]
      };
    }

    return null;
  };

  /**
   * 获取交易上架展示用的物品ID（功法堆叠显示取第一个ID）
   */
  const getDisplayId = (item: any) => {
    const itemData: any = item;

    if (itemData?.ids && Array.isArray(itemData.ids) && itemData.ids.length > 0) {
      return Number(itemData.ids[0]);
    }

    return Number(itemData?.id);
  };

  /**
   * 将统一物品格式化为"交易上架"展示（直接写入md对象）
   */
  const formatPriceInfo = (item: any): string | null => {
    if (!item.priceRange) {
      return null;
    }

    const lowestText = typeof item.currentLowestPrice === 'number' ? ` | 市场最低:${item.currentLowestPrice}` : '';

    return `   可挂区间:${item.priceRange.min}~${item.priceRange.max}灵晶${lowestText}`;
  };

  const formatUnifiedItemToMD = (md: any, input: { item: any; displayId: number; categoryCN: string }) => {
    const { item, displayId, categoryCN } = input;
    const sellCmd = `/交易上架 ${categoryCN} ${displayId}`;

    // 经验材料特殊展示（从 config 中读取）
    if (item.subtype === 'exp' && item.config?.expValue) {
      md.addText(`${displayId}、【${item.name}】 x${item.quantity}`);

      addOptions(md, [{ label: '上架', command: sellCmd }]);

      md.addText(`   经验值: ${item.config.expValue} | 品级: ${item.grade}`);
      const priceInfo = formatPriceInfo(item);

      if (priceInfo) {
        md.addNewline();
        md.addText(priceInfo);
      }

      return;
    }

    // 通用展示
    md.addText(`${displayId}、【${item.name}】 x${item.quantity}`);

    addOptions(md, [{ label: '上架', command: sellCmd }]);

    md.addText(`   品级: ${item.grade} | 境界: ${item.realm}`);
    const priceInfo = formatPriceInfo(item);

    if (priceInfo) {
      md.addNewline();
      md.addText(priceInfo);
    }
  };

  /**
   * 将储物袋物品格式化为"交易上架"展示（含蓝色上架按钮，直接写入md对象）
   */
  const formatSellItemToMD = (md: any, input: { item: any; displayId: number; categoryCN: string; categoryKey: MarketCategoryKey }) => {
    const { item, displayId, categoryCN, categoryKey } = input;
    const sellCmd = `/交易上架 ${categoryCN} ${displayId}`;

    // 统一物品系统（prop/material）
    if (isUnifiedItemCategory(categoryKey)) {
      formatUnifiedItemToMD(md, { item, displayId, categoryCN });

      return;
    }

    // 装备
    if (item?.type === 'equipment') {
      const attrs: string[] = [];

      if (Number(item.physicalAttack) > 0) {
        attrs.push(`物攻:${item.physicalAttack}`);
      }
      if (Number(item.magicAttack) > 0) {
        attrs.push(`法攻:${item.magicAttack}`);
      }
      if (Number(item.physicalDefense) > 0) {
        attrs.push(`物防:${item.physicalDefense}`);
      }
      if (Number(item.magicDefense) > 0) {
        attrs.push(`法防:${item.magicDefense}`);
      }
      if (Number(item.hp) > 0) {
        attrs.push(`生命:${item.hp}`);
      }
      if (Number(item.physicalAttackPercent) > 0) {
        attrs.push(`物攻%:${+Number(item.physicalAttackPercent).toFixed(2)}%`);
      }
      if (Number(item.magicAttackPercent) > 0) {
        attrs.push(`法攻%:${+Number(item.magicAttackPercent).toFixed(2)}%`);
      }
      if (Number(item.physicalDefensePercent) > 0) {
        attrs.push(`物防%:${+Number(item.physicalDefensePercent).toFixed(2)}%`);
      }
      if (Number(item.magicDefensePercent) > 0) {
        attrs.push(`法防%:${+Number(item.magicDefensePercent).toFixed(2)}%`);
      }
      if (Number(item.hpPercent) > 0) {
        attrs.push(`生命%:${+Number(item.hpPercent).toFixed(2)}%`);
      }
      if (Number(item.speed) > 0) {
        attrs.push(`速度:${item.speed}`);
      }
      if (Number(item.critRate) > 0) {
        attrs.push(`暴击率:${+Number(item.critRate).toFixed(2)}%`);
      }
      if (Number(item.critDamage) > 0) {
        attrs.push(`暴击伤害:${+Number(item.critDamage).toFixed(2)}%`);
      }

      md.addText(`${displayId}、【${item.name}】`);

      addOptions(md, [{ label: '上架', command: sellCmd }]);

      md.addText(`   类型: ${item.equipmentType} | 品级: ${item.grade}`);
      if (attrs.length > 0) {
        md.addNewline();
        md.addText(`   属性: ${attrs.join(' | ')}`);
      }
      const priceInfoEq = formatPriceInfo(item);

      if (priceInfoEq) {
        md.addNewline();
        md.addText(priceInfoEq);
      }

      return;
    }

    if (item?.type === 'professionTool') {
      md.addText(`${displayId}、【${item.name}】`);

      addOptions(md, [{ label: '上架', command: sellCmd }]);

      md.addText(`   类型: ${item.typeName} | 品级: ${item.grade} | 境界: ${item.realm}`);
      const priceInfoPt = formatPriceInfo(item);

      if (priceInfoPt) {
        md.addNewline();
        md.addText(priceInfoPt);
      }

      return;
    }

    // 功法
    if (item?.type === 'skillBook') {
      md.addText(`${displayId}、【${item.name}】${Array.isArray(item.ids) ? ` x${item.quantity}` : ''}`);

      addOptions(md, [{ label: '上架', command: sellCmd }]);

      if (Array.isArray(item.ids)) {
        md.addText(`   品级: ${item.grade} | 境界: ${item.realm}`);
        const priceInfoSb = formatPriceInfo(item);

        if (priceInfoSb) {
          md.addNewline();
          md.addText(priceInfoSb);
        }

        return;
      }

      const attrs: string[] = [];

      if (Number(item.physicalAttack) > 0) {
        attrs.push(`物攻:${item.physicalAttack}`);
      }
      if (Number(item.magicAttack) > 0) {
        attrs.push(`法攻:${item.magicAttack}`);
      }
      if (Number(item.physicalDefense) > 0) {
        attrs.push(`物防:${item.physicalDefense}`);
      }
      if (Number(item.magicDefense) > 0) {
        attrs.push(`法防:${item.magicDefense}`);
      }
      if (Number(item.hp) > 0) {
        attrs.push(`生命:${item.hp}`);
      }
      if (Number(item.physicalAttackPercent) > 0) {
        attrs.push(`物攻%:${+Number(item.physicalAttackPercent).toFixed(2)}%`);
      }
      if (Number(item.magicAttackPercent) > 0) {
        attrs.push(`法攻%:${+Number(item.magicAttackPercent).toFixed(2)}%`);
      }
      if (Number(item.physicalDefensePercent) > 0) {
        attrs.push(`物防%:${+Number(item.physicalDefensePercent).toFixed(2)}%`);
      }
      if (Number(item.magicDefensePercent) > 0) {
        attrs.push(`法防%:${+Number(item.magicDefensePercent).toFixed(2)}%`);
      }
      if (Number(item.hpPercent) > 0) {
        attrs.push(`生命%:${+Number(item.hpPercent).toFixed(2)}%`);
      }
      if (Number(item.speed) > 0) {
        attrs.push(`速度:${item.speed}`);
      }
      if (Number(item.critRate) > 0) {
        attrs.push(`暴击率:${+Number(item.critRate).toFixed(2)}%`);
      }
      if (Number(item.critDamage) > 0) {
        attrs.push(`暴击伤害:${+Number(item.critDamage).toFixed(2)}%`);
      }
      if (Number(item.antiCritRate) > 0) {
        attrs.push(`抗暴率:${+Number(item.antiCritRate).toFixed(2)}%`);
      }
      if (Number(item.critDamageImmunity) > 0) {
        attrs.push(`暴伤减免:${+Number(item.critDamageImmunity).toFixed(2)}%`);
      }
      if (Number(item.hitRate) > 0) {
        attrs.push(`命中率:${+Number(item.hitRate).toFixed(2)}%`);
      }
      if (Number(item.dodgeRate) > 0) {
        attrs.push(`闪避率:${+Number(item.dodgeRate).toFixed(2)}%`);
      }
      if (Number(item.speedPercent) > 0) {
        attrs.push(`速度加成:${+Number(item.speedPercent).toFixed(2)}%`);
      }

      md.addText(`   类型: ${item.skillType} | 品级: ${item.grade} | 境界: ${item.realm}`);
      if (attrs.length > 0) {
        md.addNewline();
        md.addText(`   属性: ${attrs.join(' | ')}`);
      }
      const priceInfoSk = formatPriceInfo(item);

      if (priceInfoSk) {
        md.addNewline();
        md.addText(priceInfoSk);
      }

      return;
    }

    md.addText(`${displayId}、【${item?.name ?? '未知物品'}】`);

    addOptions(md, [{ label: '上架', command: sellCmd }]);

    const priceInfoUnknown = formatPriceInfo(item);

    if (priceInfoUnknown) {
      md.addNewline();
      md.addText(priceInfoUnknown);
    }
  };

  const parsed = parseCommand(text);

  const mode = parsed?.kind ?? 'invalid';
  const args =
    parsed?.kind === 'list'
      ? { mode, category: parsed.categoryKey.type, subtype: parsed.categoryKey.subtype ?? '', page: String(parsed.page) }
      : parsed?.kind === 'start'
        ? {
            mode,
            ...(parsed.quantity !== undefined ? { preview: true } : {}),
            category: parsed.categoryKey.type,
            userItemId: parsed.userItemId,
            firstNumber: parsed.quantity ?? null,
            secondNumber: parsed.unitPrice ?? null
          }
        : { mode };
  // 分类和页码之间不能加空格，否则数字会被旧指令解析为待上架物品编号。
  const listCommand = (page: number) => (parsed?.kind === 'list' ? `/交易上架 ${parsed.categoryCN}${page}` : '/交易上架');
  let loaded;

  try {
    loaded = await runRobotBusiness(
      e,
      'market.sell',
      args,
      data => parseRobotMarketSell(data, mode, parsed && parsed.kind !== 'choose' ? parsed.categoryKey.type : ''),
      next,
      parsed?.kind === 'list'
        ? adviceRenderer(async reply => {
            await sendFailure(reply.text, reply.buttons, reply.advice, listCommand(Number.isSafeInteger(parsed.page) ? parsed.page : 1));
          })
        : feedback,
      undefined,
      handleError
    );
  } catch (error) {
    logger.error('交易上架失败:', error);
    if (parsed?.kind === 'start' && parsed.quantity !== undefined) {
      await pendingListing();
    } else {
      await sendFailure(
        mode === 'list' ? '查看上架物品列表失败，请稍后再试' : '市场上架规则加载失败，请稍后再试',
        [{ label: '返回分类', command: '/交易上架' }],
        undefined,
        parsed?.kind === 'list' ? listCommand(parsed.page) : undefined
      );
    }

    return;
  }
  if (loaded.handled || !parsed) {
    return;
  }

  if (parsed.kind === 'choose') {
    const md = Format.createMarkdown();

    md.addText('请选择要上架的物品分类：');
    md.addNewline();
    md.addNewline();
    md.addText('分类与珍宝楼筛选保持一致，选择后会展示对应可上架物品，并提供“上架”按钮');

    void message.send(FormatGui({ isPrivate, bid, title: '交易上架', content: md, footer: [...createSellCategoryButtons(), [listings, saleBack]] }));

    return;
  }

  if (parsed.kind === 'list' && loaded.data.mode === 'list') {
    try {
      const result = loaded.data.page;
      const title = `交易上架 - ${parsed.categoryCN}`;
      const buttons = createSellPageButtons(parsed.categoryCN);
      const navConfig =
        result.totalPages > 1
          ? { current: parsed.page, total: result.totalPages, count: result.total, command: `/交易上架 ${parsed.categoryCN}{page}` }
          : undefined;

      if (result.total === 0) {
        const md = Format.createMarkdown();

        md.addText('该分类暂无可上架物品');

        void message.send(
          FormatGui({
            isPrivate,
            bid,
            title,
            content: md,
            footer: buttons,
            nav: navConfig,
            keyboard: [{ label: '查看万宝楼商运', command: '/商运' }]
          })
        );

        return;
      }

      if (result.items.length === 0 && result.total > 0) {
        const md = Format.createMarkdown();

        md.addText('页码超出范围');
        md.addNewline();
        md.addText(`当前页: ${parsed.page} | 总页数: ${result.totalPages}`);

        void message.send(
          FormatGui({
            isPrivate,
            bid,
            title,
            content: md,
            footer: [
              { label: '查看末页', command: listCommand(Math.max(MIN_PAGE, result.totalPages)) },
              { label: '返回分类', command: '/交易上架' }
            ]
          })
        );

        return;
      }

      const md = Format.createMarkdown();

      md.addText('编号为物品ID，点击“上架”后按提示输入数量与单价');
      md.addNewline();
      md.addNewline();

      if (result.items.length === 0) {
        md.addText('当前页暂无可上架物品');
        md.addNewline();
        md.addNewline();

        void message.send(FormatGui({ isPrivate, bid, title, content: md, footer: buttons, nav: navConfig }));

        return;
      }

      result.items.forEach((item: any, index: number) => {
        const displayId = getDisplayId(item);

        if (!Number.isFinite(displayId) || displayId <= 0) {
          return;
        }

        formatSellItemToMD(md, { item, displayId, categoryCN: parsed.categoryCN, categoryKey: parsed.categoryKey });

        if (index < result.items.length - 1) {
          md.addNewline();
        }
      });

      md.addNewline();

      void message.send(FormatGui({ isPrivate, bid, title, content: md, footer: buttons, nav: navConfig }));
    } catch (error) {
      logger.error('查看上架物品列表失败:', error);

      await sendFailure('查看上架物品列表失败，请稍后再试', [], [], listCommand(parsed.page));
    }

    return;
  }

  if (parsed.kind !== 'start' || loaded.data.mode !== 'start') {
    return;
  }
  const categoryCN = parsed.categoryCN;
  const userItemId = parsed.userItemId;
  const range = loaded.data.range;

  const MIN_UNIT_PRICE = range.minPrice;
  const MAX_UNIT_PRICE = range.maxPrice;
  const REF_PRICE = range.referencePrice;
  const MAX_LISTING_QTY = range.maxListingQuantity;
  const hasReference = range.source !== 'fallback' && REF_PRICE > 0;
  const sourceLabel = range.source === 'median' ? '市场参考价' : '基础定价';
  const priceRangeHint =
    (range.refineValue ? `（底价已含精炼价值 ${range.refineValue} 灵晶）` : '') +
    (range.upgradeValue ? `（底价已含升级价值 ${range.upgradeValue} 灵晶）` : '') +
    (!hasReference ? '（暂无可靠参考价，请自行输入单价）' : `（${sourceLabel} ${REF_PRICE} 灵晶）`);

  // 装备、天工和功法数量固定为1
  const isFixedQtyCategory = range.fixedQuantity;
  const providedQty = parsed.quantity;
  const providedPrice = parsed.unitPrice;

  // 对于装备/功法：用户提供的第一个数字即为单价，数量固定为1
  let quantity: number;
  let unitPriceAmount: number | undefined;

  if (isFixedQtyCategory) {
    quantity = 1;
    unitPriceAmount = providedQty; // 装备/功法场景：第一个数字即为单价
  } else {
    quantity = providedQty ?? 0;
    unitPriceAmount = providedPrice;
  }

  const buildUsageHint = () => {
    const md = Format.createMarkdown();

    const validReference = hasReference && REF_PRICE >= MIN_UNIT_PRICE && REF_PRICE <= MAX_UNIT_PRICE;

    if (range.upgradeValue || range.refineValue) {
      const cmd = '/交易上架 ' + categoryCN + ' ' + userItemId + ' ';
      const fmt = (v: number) => v.toLocaleString('zh-CN');
      const suggested = range.suggestedPrice;

      md.addBold(range.itemName?.length ? range.itemName : categoryCN).addText(' #' + userItemId);
      if (range.equipmentGrade && range.equipmentSlot) {
        md.addNewline().addText('品级：' + range.equipmentGrade + ' · ' + range.equipmentSlot);
      }
      if (hasReference) {
        md.addNewline().addText('基础参考价：' + fmt(REF_PRICE) + ' 灵晶');
      }
      if (range.refineValue) {
        md.addNewline().addText('精炼附加值：' + fmt(range.refineValue) + ' 灵晶');
      }
      if (range.upgradeValue) {
        md.addNewline().addText('升级附加值：' + fmt(range.upgradeValue) + ' 灵晶');
      }
      if (suggested) {
        md.addNewline().addText('建议售价：' + fmt(suggested) + ' 灵晶');
      }
      md.addNewline().addText('可售范围：' + fmt(MIN_UNIT_PRICE) + '～' + fmt(MAX_UNIT_PRICE) + ' 灵晶');
      addOptions(md, [
        { label: '最低价', command: cmd + MIN_UNIT_PRICE },
        ...(suggested && suggested !== MIN_UNIT_PRICE && suggested !== MAX_UNIT_PRICE ? [{ label: '建议价', command: cmd + suggested }] : []),
        ...(MIN_UNIT_PRICE !== MAX_UNIT_PRICE ? [{ label: '最高价', command: cmd + MAX_UNIT_PRICE }] : [])
      ]);
      void message.send(
        FormatGui({
          isPrivate,
          bid,
          title: '珍宝楼 · 装备上架',
          content: md,
          footer: [
            { label: '自定义售价', command: cmd, autoEnter: false },
            { label: '返回珍宝楼', command: '/珍宝楼' }
          ]
        })
      );

      return;
    }
    md.addText(`分类：${categoryCN} | 背包ID：${userItemId}`);
    md.addNewline();
    if (isFixedQtyCategory) {
      md.addText(`请发送：/交易上架 ${categoryCN} ${userItemId} 单价`);
      md.addNewline();
      md.addText(`单价区间：${MIN_UNIT_PRICE}~${MAX_UNIT_PRICE} 灵晶${priceRangeHint}`);
      addOptions(md, [
        { label: '最低价', command: `/交易上架 ${categoryCN} ${userItemId} ${MIN_UNIT_PRICE}` },
        { label: '最高价', command: `/交易上架 ${categoryCN} ${userItemId} ${MAX_UNIT_PRICE}` },
        ...(validReference ? [{ label: '参考价', command: `/交易上架 ${categoryCN} ${userItemId} ${REF_PRICE}` }] : [])
      ]);
    } else {
      md.addText(`请发送：/交易上架 ${categoryCN} ${userItemId} 数量 单价`);
      md.addNewline();
      md.addText(`数量：1~${MAX_LISTING_QTY}；单价区间：${MIN_UNIT_PRICE}~${MAX_UNIT_PRICE} 灵晶${priceRangeHint}`);
      addOptions(md, [
        { label: '最低价', command: `/交易上架 ${categoryCN} ${userItemId} 1 ${MIN_UNIT_PRICE}` },
        { label: '最高价', command: `/交易上架 ${categoryCN} ${userItemId} 1 ${MAX_UNIT_PRICE}` },
        ...(validReference ? [{ label: '参考价', command: `/交易上架 ${categoryCN} ${userItemId} 1 ${REF_PRICE}` }] : [])
      ]);
    }

    void message.send(FormatGui({ isPrivate, bid, title: '交易上架', content: md, footer: [listings, saleBack] }));
  };

  // 数量/单价未补齐 → 展示提示
  if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPriceAmount) || (unitPriceAmount as number) <= 0) {
    buildUsageHint();

    return;
  }

  try {
    if (loaded.data.sale) {
      const receipts = await message.send(saleView(e, loaded.data, false));

      trackStage(e, '珍宝楼普通上架预览送达', receipts.length > 0 && receipts.every(r => r.code === ResultCode.Ok));

      return;
    }
    if (!loaded.data.message?.trim() || !loaded.data.listingId || loaded.data.listingId < 1) {
      throw new Error('交易上架响应不完整');
    }

    const md = Format.createMarkdown();

    if (loaded.data.message && unitPriceAmount) {
      publishMarketListing(loaded.data.listingId, parsed.categoryKey.type, unitPriceAmount, quantity);
    }
    md.addText(loaded.data.message);
    md.addNewline();
    md.addText(`上架ID：${loaded.data.listingId}`);

    void message.send(FormatGui({ isPrivate, bid, title: '交易上架', content: md, footer: [listings, saleBack] }));
  } catch (error) {
    logger.error('交易上架回执待核对:', error);
    await pendingListing();
  }
});
