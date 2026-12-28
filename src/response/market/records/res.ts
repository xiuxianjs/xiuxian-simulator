import { formatGameTime } from '@src/utils/gameTime';
import { useMessage } from '@src/utils/useMessage';
import { parseMarketTradesBubble } from '@src/api/bot/market-trade-bubble';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

/**
 * 解析指令参数
 * - 指令格式：
 *   - /我的交易记录
 *   - /我的交易记录 1
 *   - /我的交易记录 买 1
 *   - /我的交易记录 卖 1
 */
const parseQuery = (text: string): { mode: 'all' | 'buy' | 'sell'; page: number } => {
  const m = text.match(/(?:我的记录|我的交易记录)(?:\s*(买|卖))?(?:\s*(\d+))?/);
  const mode = m?.[1] === '买' ? 'buy' : m?.[1] === '卖' ? 'sell' : 'all';
  const pageRaw = m?.[2];
  const page = pageRaw ? Math.max(1, Number(pageRaw)) : 1;

  if (!Number.isFinite(page)) {
    return { mode, page: 1 };
  }

  return { mode, page: Math.floor(page) };
};

/**
 * 我的交易记录指令
 * - 默认按时间倒序
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const text = (e.MessageText ?? '').trim();
  const query = parseQuery(text);

  const [, next] = useEvent();
  const tabs = [
    { label: '全部', selected: query.mode === 'all', command: '/我的交易记录' },
    { label: '买入', selected: query.mode === 'buy', command: '/我的交易记录 买' },
    { label: '卖出', selected: query.mode === 'sell', command: '/我的交易记录 卖' }
  ];
  const active = tabs[query.mode === 'buy' ? 1 : query.mode === 'sell' ? 2 : 0];
  const frame = { isPrivate, bid, title: '我的交易记录', header: tabs };
  const back = { label: '返回珍宝楼', command: '/珍宝楼' };
  const sendFailure = async (reason: string) => {
    await message.send(
      FormatGui({
        ...frame,
        content: Format.createMarkdown().addText('状态：加载失败').addNewline().addText(reason),
        footer: [{ label: '刷新本页', command: active.command + ' ' + query.page }, back]
      })
    );
  };
  let loaded;

  try {
    loaded = await runRobotBusiness(
      e,
      'market.records',
      { mode: query.mode, page: String(query.page), projection: 'bubble' },
      parseMarketTradesBubble,
      next,
      async reply => {
        await sendFailure(reply.text);
      }
    );
  } catch (error) {
    logger.error('查看我的交易记录失败:', error);
    await sendFailure('查看我的交易记录失败，请稍后再试');

    return;
  }
  if (loaded.handled) {
    return;
  }

  const data = loaded.data;
  const content = Format.createMarkdown();
  const footer = [back];

  if (!data.rows.length) {
    if (data.total === 0) {
      content.addText(query.mode === 'all' ? '暂无交易记录' : '暂无' + active.label + '记录');
    } else {
      content.addText('本页暂无记录，请查看末页');
      footer.unshift({ label: '查看末页', command: active.command + ' ' + data.totalPages });
    }
  } else {
    content.addText('状态：' + active.label + '记录 · 最新成交在前').addNewline();
  }

  for (const row of data.rows) {
    const buying = row.role === 'buy';
    const unit = row.currencyName;
    const lines = [
      `【${buying ? '买入' : '卖出'} · ${row.itemCategoryLabel}】${row.itemName} #${row.listingId}`,
      '成交时间：' + formatGameTime(row.created_at),
      `数量：${row.displayQuantity}  单价：${row.displayUnitPrice} ${unit}`,
      `总价：${row.displayTotalPrice} ${unit}`,
      buying ? '卖家：' + row.counterpartyName : '买家：匿名'
    ];

    if (!buying) {
      lines.push(`手续费：${row.displayFee} ${unit}  实得：${row.displaySellerReceive} ${unit}`);
    }
    content.addBlockquote(createQuoteMarkdown(lines));
  }

  await message.send(
    FormatGui({
      ...frame,
      content,
      nav: data.rows.length ? { current: data.currentPage, total: data.totalPages, count: data.total, command: active.command + ' {page}' } : undefined,
      footer
    })
  );
});
