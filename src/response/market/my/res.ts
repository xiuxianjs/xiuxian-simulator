import { formatGameTime } from '@src/utils/gameTime';
import { useMessage } from '@src/utils/useMessage';
import { parseMyMarketListingsBubble } from '@src/api/bot/my-market-listings';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
import { marketSpiritPetLines } from '../spiritPetFacts';
/**
 * 我的上架列表指令
 * - 指令格式：/我的上架 [页码]
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const text = (e.MessageText ?? '').trim();
  const m = text.match(/我的上架(?:\s*(\d+))?/);
  const page = m?.[1] ? Math.max(1, Number(m[1])) : 1;

  const [, next] = useEvent();
  const frame = { isPrivate, bid, title: '我的上架' };
  const footer = [
    { label: '交易记录', command: '/我的交易记录' },
    { label: '上架', command: '/交易上架' },
    { label: '返回珍宝楼', command: '/珍宝楼' }
  ];
  const sendFailure = async (text: string) => {
    await message.send(
      FormatGui({
        ...frame,
        content: Format.createMarkdown().addText('状态：加载失败').addNewline().addText(text),
        footer: [{ label: '刷新本页', command: '/我的上架 ' + page }, ...footer]
      })
    );
  };
  let loaded;

  try {
    loaded = await runRobotBusiness(e, 'market.my-listings', { page, projection: 'bubble' }, parseMyMarketListingsBubble, next, async reply => {
      await sendFailure(reply.text);
    });
  } catch (error) {
    logger.error('查看我的上架失败:', error);
    await sendFailure('查看我的上架失败，请稍后再试');

    return;
  }
  if (loaded.handled) {
    return;
  }

  const data = loaded.data;
  const contentMd = Format.createMarkdown();

  if (!data.items.length) {
    const stale = data.pagination.totalPages > 0 && page > data.pagination.totalPages;

    contentMd.addText(stale ? '本页已失效，请查看末页' : '暂无上架物品');
    if (stale) {
      footer.unshift({ label: '查看末页', command: '/我的上架 ' + data.pagination.totalPages });
    }
  } else {
    contentMd.addText('状态：仅可下架本人未锁定的商品').addNewline();
  }

  data.items.forEach(it => {
    const totalPrice = it.totalPriceAmount;
    const typeLabel = it.itemCategoryLabel;
    const locked = Boolean(it.lockTag) || Boolean(it.lockedUntil);
    const fish = it.itemCategory === 'fish';
    const time = formatGameTime(it.displayTime);
    const lines = [`【${typeLabel}】 ${it.itemName} · 上架 #${it.listingId}`, `剩余数量：${it.quantity}`];

    if (it.spiritPet) {
      lines.push(...marketSpiritPetLines(it.spiritPet, true));
    } else if (fish) {
      const grams = it.weightG!;

      lines.push(`重量：${Math.trunc(grams / 1000)}.${String(grams % 1000).padStart(3, '0')} kg`);
    } else if (it.attributeText) {
      lines.push(`属性：${it.attributeText}`);
    }
    const price = it.spiritPet
      ? `售价：${totalPrice} ${it.currencyName}`
      : `单价：${it.unitPriceAmount} ${it.currencyName}  总价：${totalPrice} ${it.currencyName}`;

    lines.push(price, `${it.expiresAt ? '到期' : '上架'}时间：${time}`);
    if (locked) {
      lines.push(it.lockedUntil ? '锁定至：' + formatGameTime(it.lockedUntil) : '锁定中');
    }
    contentMd.addBlockquote(createQuoteMarkdown(lines, locked ? [] : [{ label: '下架', command: `/交易下架 ${it.listingId}` }]));
  });

  await message.send(
    FormatGui({
      ...frame,
      content: contentMd,
      nav: data.items.length ? { current: data.pagination.currentPage, total: data.pagination.totalPages, command: '/我的上架 {page}' } : undefined,
      header: [
        { label: '搜索', command: '/珍宝楼 搜索' },
        { label: '筛选', command: '/珍宝楼 筛选' }
      ],
      footer
    })
  );
});
