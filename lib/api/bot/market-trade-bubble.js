import { parseGameTime } from "../../utils/gameTime.js";
import { number, record, text } from "../schemas/ranking-values.js";
import { parseBackendMarketTrades } from "./queries.js";

//#region src/api/bot/market-trade-bubble.ts
function parseMarketTradesBubble(value) {
	const data = record(value);
	if ("mode" in data) {
		const full = parseBackendMarketTrades(value);
		return {
			...full,
			rows: full.rows.map((row) => ({
				...row,
				counterpartyName: row.role === "buy" ? row.seller?.name ?? String(row.sellerUserId) : "匿名"
			}))
		};
	}
	if (!Array.isArray(data.items)) throw new Error("查询接口缺少列表");
	return {
		total: number(data.total),
		currentPage: number(data.currentPage),
		totalPages: number(data.totalPages),
		rows: data.items.map((value) => {
			const item = record(value);
			const role = item.role;
			if (role !== "buy" && role !== "sell") throw new Error("交易记录缺少交易角色");
			const createdAt = parseGameTime(text(item.createdAt));
			if (!createdAt) throw new Error("查询接口日期无效");
			return {
				listingId: number(item.listingId),
				role,
				counterpartyName: role === "sell" ? "匿名" : text(item.counterpartyName),
				itemCategoryLabel: text(item.itemCategoryLabel),
				itemName: text(item.itemName),
				currencyName: text(item.currencyName),
				displayQuantity: number(item.displayQuantity),
				displayUnitPrice: number(item.displayUnitPrice),
				displayTotalPrice: number(item.displayTotalPrice),
				displayFee: role === "sell" ? number(item.displayFee) : 0,
				displaySellerReceive: role === "sell" ? number(item.displaySellerReceive) : 0,
				created_at: createdAt
			};
		})
	};
}

//#endregion
export { parseMarketTradesBubble };