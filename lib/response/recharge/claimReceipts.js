//#region src/response/recharge/claimReceipts.ts
function claimReceipts(value, batch, decode) {
	if (!batch) return [decode(value)];
	const rows = value?.claims;
	if (!Array.isArray(rows) || !rows.length) throw new Error("批领回执不完整，请返回奖励页核对。");
	return rows.map(decode);
}

//#endregion
export { claimReceipts };