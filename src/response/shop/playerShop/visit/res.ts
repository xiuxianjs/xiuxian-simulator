import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parsePlayerShopBubble } from '@src/api/bot/player-shop-visit-query';
import { selects } from '@src/response/config';
import { appendCurrencyCardToMd } from '@src/utils/currencyCardHelper';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { resolveRobotTargetFromArg } from '@src/utils/targetUid';
import { Format, onResponse, useMention, useEvent } from 'alemonjs';
/** 共享导航 */
const SHOP_HEADER = [
  { label: '小店列表', command: '/小店' },
  { label: '我的小店', command: '/我的小店' },
  { label: '珍宝楼', command: '/珍宝楼' }
];

/**
 * 逛店指令（查看他人店铺）
 * - 指令格式：/逛店 用户UID/@目标 [页码]
 * - 展示该玩家的店铺信息和在售物品
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [mention] = useMention();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();
  const text = (e.MessageText ?? '').trim();
  const m = text.match(/逛店\s+(\S+)(?:\s+(\d+))?/);

  const page = m?.[2] ? Math.max(1, Number(m[2])) : 1;
  const back = [
    { label: '返回小店列表', command: '/小店' },
    { label: '返回珍宝楼', command: '/珍宝楼' }
  ];
  const sendFailure = async (text: string) => {
    const missing = text.includes('尚未开店');
    const invalid = text.includes('请指定') || text.includes('请提供');
    const status = missing ? '暂无店铺' : invalid ? '请指定店主' : '加载失败';
    const retry = !missing && !invalid && m && /^\d+$/.test(m[1]) ? [{ label: '刷新本页', command: `/逛店 ${m[1]} ${page}`, autoEnter: false }] : [];

    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '逛店',
        content: Format.createMarkdown()
          .addText('状态：' + status)
          .addNewline()
          .addText(text),
        footer: [...retry, ...back]
      })
    );
  };

  try {
    const target = m ? await resolveRobotTargetFromArg(m[1], mention) : null;
    const result = await runRobotBusiness(
      e,
      'player-shop.visit',
      { mode: m ? 'visit' : 'usage', target, page: String(page), projection: 'bubble' },
      parsePlayerShopBubble,
      next,
      async reply => {
        await sendFailure(reply.text);
      }
    );

    if (result.handled) {
      return;
    }

    const { shop, items: listings, pagination, currencies } = result.data;

    const contentMd = Format.createMarkdown();

    const stale = listings.length === 0 && page > pagination.totalPages && pagination.totalPages > 0;
    const status = stale
      ? '本页已失效'
      : !listings.length
        ? '暂无在售商品'
        : shop.activeListings === undefined
          ? '在售商品'
          : '在售 ' + shop.activeListings + ' 件';

    contentMd.addText('状态：' + status).addNewline();
    contentMd.addText('店铺：' + shop.shopName + (shop.shopId ? ' #' + shop.shopId : '')).addNewline();
    contentMd.addText(`店主：${shop.ownerName} #${shop.userId}`).addNewline();
    contentMd.addText('等级：' + shop.levelName + (shop.level === undefined ? '' : '（Lv.' + shop.level + '）')).addNewline();
    contentMd.addText(`热度：${shop.heatScore} · 成交：${shop.totalSales}笔`).addNewline();
    appendCurrencyCardToMd(contentMd, currencies);

    if (shop.description) {
      contentMd.addBlockquote(Format.createMarkdown().addText(`${shop.description}`));
    }

    // 在售物品列表
    if (listings.length === 0) {
      if (stale) {
        back.unshift({ label: '查看末页', command: `/逛店 ${shop.userId} ${pagination.totalPages}` });
      }
      contentMd.addNewline();
    } else {
      listings.forEach(it => {
        const canBuy = it.canPurchase;
        const typeLabel = it.itemCategoryLabel;

        const lines = [`【${typeLabel}】 ${it.itemName} #${it.listingId} ×${it.quantity}`];

        if (it.attributeText) {
          lines.push(`属性：${it.attributeText}`);
        }
        lines.push(`单价：${it.unitPriceAmount} ${it.currencyName}`);
        contentMd.addBlockquote(createQuoteMarkdown(lines, canBuy ? [{ label: '购买', command: `/选购 ${it.listingId}`, autoEnter: false }] : []));
      });
    }

    const { currentPage, totalPages } = pagination;

    void message.send(
      FormatGui({
        isPrivate,
        bid,
        title: `逛店 - ${shop.shopName}`,
        header: SHOP_HEADER.slice(1, 2),
        content: contentMd,
        footer: back,
        nav: listings.length ? { current: currentPage, total: totalPages, command: `/逛店 ${shop.userId} {page}`, autoEnter: false } : undefined
      })
    );
  } catch {
    await sendFailure('获取店铺信息失败，请稍后再试');
  }
});
