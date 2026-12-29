import { parseGuildRedPackets } from "./guild-red-packets-queries.js";
import { parseGuildMyRedPackets } from "./guild-my-red-packets-queries.js";

//#region src/api/bot/guild-packet-page.ts
function packetPage(value, page, legacy, parse) {
	const size = 5;
	const data = value;
	if (data?.items === void 0) {
		const { guildName, packets } = legacy(value);
		const offset = (page - 1) * size;
		return {
			guildName,
			total: packets.length,
			items: packets.slice(offset, offset + size)
		};
	}
	const { guildName, total, items } = data;
	if (data.page !== page || guildName !== null && typeof guildName !== "string" || typeof total !== "number" || !Number.isSafeInteger(total) || total < 0 || total > 20 || !Array.isArray(items) || items.length !== Math.max(0, Math.min(size, total - (page - 1) * size))) throw new Error("红包页数据不完整");
	return {
		guildName,
		total,
		items: items.map((row) => {
			if (!row || !Number.isSafeInteger(row.id) || !Number.isSafeInteger(row.perAmount) || typeof row.currencyName !== "string") throw new Error("红包字段不完整");
			return parse(row);
		})
	};
}
function parseClaimPacketPage(value, page) {
	return packetPage(value, page, (raw) => {
		const data = parseGuildRedPackets(raw);
		return {
			...data,
			packets: data.packets.map((p) => p.expiresAt ? p : {
				...p,
				remainingTimeText: ""
			})
		};
	}, (row) => {
		if (!Number.isSafeInteger(row.remaining) || typeof row.remainingTimeText !== "string" || typeof row.canClaim !== "boolean" || typeof row.claimStatus !== "string" || row.senderId !== void 0 && !Number.isSafeInteger(row.senderId) || row.senderName !== void 0 && typeof row.senderName !== "string" || !Number.isSafeInteger(row.remainingAmount)) throw new Error("可领红包字段不完整");
		return row;
	});
}
function parseSentPacketPage(value, page) {
	return packetPage(value, page, parseGuildMyRedPackets, (row) => {
		if (!Number.isSafeInteger(row.packetCount) || !Number.isSafeInteger(row.claimedCount) || typeof row.statusText !== "string" || typeof row.canRecycle !== "boolean" || row.recycleAmount !== void 0 && !Number.isSafeInteger(row.recycleAmount)) throw new Error("已发红包字段不完整");
		return {
			...row,
			recycleAmount: row.recycleAmount ?? 0
		};
	});
}

//#endregion
export { parseClaimPacketPage, parseSentPacketPage };