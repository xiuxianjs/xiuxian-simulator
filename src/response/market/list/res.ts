import { parseMarketBubble } from '@src/api/bot/market-bubble-query';
import { parseRobotMarketFishDetail } from '@src/api/bot/market-robot-query';
import { selects } from '@src/response/config';
import {
  appendMarketCommandGuide,
  createMarketCommandBar,
  getMarketEmptyText,
  marketSearchCommand,
  parseMarketCommand,
  shouldQueryMarket
} from '@src/response/market/command';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { formatNumber } from '@src/utils/formatHelper';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { useMessage } from '@src/utils/useMessage';
import { Format, onResponse, useEvent } from 'alemonjs';
import { buildBubble } from '@src/response/presentation';
import { marketSpiritPetLines } from '../spiritPetFacts';

const appendMarketCurrencyText = (md: ReturnType<typeof Format.createMarkdown>, spiritsCrystal: number) => {
  md.addText(`灵晶：${formatNumber(spiritsCrystal)}`);
  md.addNewline();
};

const appendQuotaText = (md: ReturnType<typeof Format.createMarkdown>, quota?: { dailyLimit: number; dailyUsed: number; remaining: number }) => {
  if (!quota) {
    return;
  }

  if (quota.remaining <= 0) {
    md.addText(`今日已限额（${formatNumber(quota.dailyUsed)}/${formatNumber(quota.dailyLimit)}）`);
  } else {
    md.addText(`今日限额：${formatNumber(quota.remaining)}（${formatNumber(quota.dailyUsed)}/${formatNumber(quota.dailyLimit)}）`);
  }
  md.addNewline();
};

/**
 * 交易所列表 / 搜索 / 筛选指令
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const text = (e.MessageText ?? '').trim();
  const [, next] = useEvent();
  const detail = /^(?:[!！/#＃])?(?:交易所|珍宝楼)\s+查看鱼类(?:\s+(.*))?$/.exec(text);

  if (detail) {
    const title = '珍宝楼 · 鱼类详情';
    const footer = [{ label: '返回', command: '/珍宝楼', autoEnter: false }];
    const sendDetail = (content: ReturnType<typeof Format.createMarkdown>) => message.send(FormatGui({ isPrivate, bid, title, content, footer }));
    const listingId = Number(detail[1]);

    if (!/^[1-9]\d*$/.test(detail[1] ?? '') || !Number.isSafeInteger(listingId)) {
      await sendDetail(Format.createMarkdown().addText('请输入有效的鱼类挂单编号。'));

      return;
    }
    try {
      const result = await runRobotBusiness(
        e,
        'market.fish-detail',
        { listingId },
        data => parseRobotMarketFishDetail(data, listingId),
        next,
        async reply => {
          await sendDetail(Format.createMarkdown().addText(reply.text));
        }
      );

      if (!result.handled) {
        const fish = result.data;
        const weight = `${Math.trunc(fish.weightG / 1000)}.${String(fish.weightG % 1000).padStart(3, '0')} kg`;
        const content = Format.createMarkdown().addBlockquote(
          createQuoteMarkdown([
            `【${listingId}】${fish.itemName} #${fish.catchId}`,
            `境界：${fish.fishRealmName}`,
            `重量：${weight}`,
            `单价：${fish.unitPriceAmount} ${fish.currencyName}  卖家：${fish.sellerName}`
          ])
        );

        await sendDetail(content);
      }
    } catch (error) {
      logger.error('查看珍宝楼鱼类详情失败:', error);
      await sendDetail(Format.createMarkdown().addText('查看鱼类详情失败，请稍后再试。'));
    }

    return;
  }
  const listing = /^(?:[!！/#＃])?(?:交易所|珍宝楼)\s+查看商品(?:\s+(.*))?$/.exec(text);

  if (listing) {
    const listingId = Number(listing[1]);
    const frame = { isPrivate, bid, title: '珍宝楼 · 商品详情', footer: [{ label: '返回珍宝楼', command: '/珍宝楼', autoEnter: false }] };
    const send = (lines: string[], actions: { label: string; command: string; autoEnter: boolean }[] = []) => {
      return message.send(buildBubble({ ...frame, sections: [{ lines, actions }] }));
    };

    if (!/^[1-9]\d*$/.test(listing[1] ?? '') || !Number.isSafeInteger(listingId)) {
      await send(['请输入有效的商品挂单编号。']);

      return;
    }
    try {
      const result = await runRobotBusiness(
        e,
        'market.browse',
        { view: 'browse', projection: 'bubble', listingId },
        value => parseMarketBubble(value, 'browse'),
        next,
        async reply => {
          await send(['状态：加载失败', reply.text]);
        }
      );

      if (result.handled || result.data.view !== 'browse') {
        return;
      }
      const item = result.data.items[0];

      if (!item) {
        await send(['状态：商品已下架或过期', '挂单 #' + listingId]);

        return;
      }
      if (item.listingId !== listingId || result.data.items.length !== 1) {
        throw new Error('挂单编号不匹配');
      }
      const lines = [
        '状态：' + (item.canPurchase ? '可选购' : (item.purchaseUnavailableReason ?? '暂不可购买')),
        item.itemName + ' #' + listingId,
        '卖家：' + item.sellerName,
        '数量：' + item.quantity,
        '单价：' + item.unitPriceAmount + ' ' + item.currencyName,
        ...(item.attributeText ? ['属性：' + item.attributeText] : []),
        ...(item.upgradeHint ? [item.upgradeHint] : []),
        ...(item.spiritPet ? marketSpiritPetLines(item.spiritPet, true) : [])
      ];

      await send(lines, item.canPurchase ? [{ label: '选购', command: '/选购 ' + listingId, autoEnter: false }] : []);
    } catch {
      await send(['状态：加载失败，请重新查看商品。']);
    }

    return;
  }
  const parsed = parseMarketCommand(text);

  if (!parsed) {
    return;
  }

  const bar = undefined;
  const commandBar = (reference?: string) => createMarketCommandBar(parsed, reference).map(row => row.map(button => ({ ...button, autoEnter: false })));
  const fallbackFooter = commandBar();
  const view = shouldQueryMarket(parsed) ? 'browse' : 'guide';
  const sendFailure = (text: string) => message.send(
      FormatGui({
        isPrivate,
        bid,
        title: parsed.title,
        bar,
        content: Format.createMarkdown().addText(text),
        footer: fallbackFooter
      })
    );
  let loaded;

  try {
    loaded = await runRobotBusiness(
      e,
      'market.browse',
      {
        view,
        ...(view === 'browse'
          ? {
              projection: 'bubble',
              categoryType: parsed.categoryKey?.type ?? '',
              categorySubtype: parsed.categoryKey?.subtype ?? '',
              keyword: parsed.keyword ?? '',
              ...(parsed.searchReference ? { searchReference: parsed.searchReference } : {}),
              sort: parsed.sort ?? 'latest',
              page: String(parsed.page)
            }
          : {})
      },
      data => parseMarketBubble(data, view),
      next,
      async reply => {
        await sendFailure(reply.text);
      }
    );
  } catch (error) {
    logger.error('查看珍宝楼失败:', error);
    await sendFailure('状态：加载失败 · 查看珍宝楼失败，请稍后再试');

    return;
  }
  if (loaded.handled) {
    return;
  }

  if (loaded.data.view === 'guide') {
    const contentMd = Format.createMarkdown();

    if (loaded.data.spiritsCrystal !== null) {
      appendMarketCurrencyText(contentMd, loaded.data.spiritsCrystal);
    } else {
      logger.error('查看珍宝楼失败:', '货币余额暂时不可用');
    }
    contentMd.addNewline();

    appendMarketCommandGuide(contentMd, parsed);
    contentMd.addNewline();

    void message.send(
      FormatGui({
        isPrivate,
        bid,
        title: parsed.title,
        bar,
        content: contentMd,
        footer: fallbackFooter
      })
    );

    return;
  }

  const data = loaded.data;
  const reference = parsed.mode === 'search' ? data.searchReference : undefined;
  const footer = commandBar(reference);

  if (parsed.mode !== 'browse') {
    footer.push([{ label: '返回珍宝楼', command: '/珍宝楼', autoEnter: false }]);
  }
  const pageCommand = parsed.mode === 'search' ? reference && marketSearchCommand(reference, parsed.sortCN, '{page}') : parsed.pageCommand;
  const contentMd = Format.createMarkdown();

  appendMarketCurrencyText(contentMd, data.spiritsCrystal);
  appendQuotaText(contentMd, data.quota);
  contentMd.addNewline();

  appendMarketCommandGuide(contentMd, parsed);
  if (parsed.mode === 'search' && !reference && data.pagination.totalPages > 1) {
    contentMd.addText('搜索翻页暂不可用，请重新输入关键词。');
  }
  contentMd.addNewline();
  contentMd.addNewline();

  if (data.items.length === 0) {
    contentMd.addText('状态：暂无商品').addNewline().addText(getMarketEmptyText(parsed));
    contentMd.addNewline();

    void message.send(
      FormatGui({
        isPrivate,
        bid,
        title: parsed.title,
        bar,
        content: contentMd,
        footer
      })
    );

    return;
  }

  /** 物品分类→详情指令参数映射 */
  const CATEGORY_DETAIL_MAP: Record<string, string> = {
    item: '物品',
    equipment: '装备',
    profession_tool: '天工',
    skill_book: '功法'
  };

  data.items.forEach(it => {
    const canBuy = it.canPurchase;
    const typeLabel = it.itemCategoryLabel;
    const fish = it.itemCategory === 'fish';
    const lines = [`【${it.listingId}】【${typeLabel}】 ${it.itemName}${fish || it.spiritPet ? '' : `×${it.quantity}`}`];
    const mktBtns: { label: string; command: string; autoEnter?: boolean }[] = [];

    if (!fish) {
      mktBtns.push({ label: '商品详情', command: '/珍宝楼 查看商品 ' + it.listingId, autoEnter: false });
    }
    if (canBuy) {
      mktBtns.push({ label: fish ? '购买1尾' : it.spiritPet ? '购买预览' : '购买', command: `/选购 ${it.listingId}${fish ? ' 1' : ''}`, autoEnter: false });
    }

    const detailCN = CATEGORY_DETAIL_MAP[it.itemCategory];

    if (detailCN && it.templateItemId) {
      mktBtns.push({ label: '查看', command: `/物品详情 ${detailCN} ${it.templateItemId}`, autoEnter: false });
    }

    if (it.spiritPet) {
      lines.push(...marketSpiritPetLines(it.spiritPet, true));
    } else if (fish) {
      if (Number.isSafeInteger(it.weightG) && it.weightG! > 0) {
        const weight = `${Math.trunc(it.weightG! / 1000)}.${String(it.weightG! % 1000).padStart(3, '0')} kg`;
        const realm = ['凡鱼', '炼气', '筑基', '金丹', '元婴', '化神', '洞虚', '合体', '大乘', '仙'][it.fishRealm ?? 0];

        lines.push(`重量：${weight}${realm ? ` · 境界：${realm}` : ''}`);
      }
      mktBtns.push({ label: '查看', command: `/珍宝楼 查看鱼类 ${it.listingId}`, autoEnter: false });
    } else {
      if (it.attributeText) {
        lines.push(`属性：${it.attributeText}`);
      }
      if (it.upgradeHint) {
        lines.push(`提示：${it.upgradeHint}`);
      }
    }
    lines.push(`${fish ? '整尾价格' : it.spiritPet ? '售价' : '单价'}：${it.unitPriceAmount} ${it.currencyName}  卖家：${it.sellerName}`);
    if (!canBuy) {
      lines.push('状态：' + (it.purchaseUnavailableReason ?? '暂不可购买'));
    }
    contentMd.addBlockquote(createQuoteMarkdown(lines, mktBtns));
  });

  void message.send(
    FormatGui({
      isPrivate,
      bid,
      title: parsed.title,
      bar,
      content: contentMd,
      nav: pageCommand
        ? {
            current: data.pagination.currentPage,
            total: data.pagination.totalPages,
            count: data.pagination.total,
            command: pageCommand,
            autoEnter: false
          }
        : undefined,
      footer
    })
  );
});
