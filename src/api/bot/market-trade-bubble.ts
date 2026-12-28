import { parseGameTime } from '@src/utils/gameTime';
import { number as integer, record, text } from '../schemas/ranking-values';
import { parseBackendMarketTrades } from './queries';

export function parseMarketTradesBubble(value: unknown) {
  const data = record(value);

  if ('mode' in data) {
    const full = parseBackendMarketTrades(value);

    return {
      ...full,
      rows: full.rows.map(row => ({
        ...row,
        counterpartyName: row.role === 'buy' ? (row.seller?.name ?? String(row.sellerUserId)) : '匿名'
      }))
    };
  }

  if (!Array.isArray(data.items)) {
    throw new Error('查询接口缺少列表');
  }

  return {
    total: integer(data.total),
    currentPage: integer(data.currentPage),
    totalPages: integer(data.totalPages),
    rows: data.items.map(value => {
      const item = record(value);
      const role = item.role;

      if (role !== 'buy' && role !== 'sell') {
        throw new Error('交易记录缺少交易角色');
      }

      const createdAt = parseGameTime(text(item.createdAt));

      if (!createdAt) {
        throw new Error('查询接口日期无效');
      }

      return {
        listingId: integer(item.listingId),
        role,
        counterpartyName: role === 'sell' ? '匿名' : text(item.counterpartyName),
        itemCategoryLabel: text(item.itemCategoryLabel),
        itemName: text(item.itemName),
        currencyName: text(item.currencyName),
        displayQuantity: integer(item.displayQuantity),
        displayUnitPrice: integer(item.displayUnitPrice),
        displayTotalPrice: integer(item.displayTotalPrice),
        displayFee: role === 'sell' ? integer(item.displayFee) : 0,
        displaySellerReceive: role === 'sell' ? integer(item.displaySellerReceive) : 0,
        created_at: createdAt
      };
    })
  };
}
