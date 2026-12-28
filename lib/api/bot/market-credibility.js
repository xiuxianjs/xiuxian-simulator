//#region src/api/bot/market-credibility.ts
function parseMarketCredibility(data) {
	const row = data;
	if (!row || typeof row !== "object" || Array.isArray(row) || typeof row.isAboveThreshold !== "boolean" || typeof row.progressBar !== "string" || typeof row.statusText !== "string") throw new Error("信誉资料不完整");
	for (const key of [
		"baseScore",
		"vipBonus",
		"monthCardBonus",
		"activityScore",
		"totalScore",
		"threshold",
		"dailyFreeCancelLimit",
		"maxScore"
	]) if (typeof row[key] !== "number" || !Number.isSafeInteger(row[key])) throw new Error("信誉资料数值不完整");
	return row;
}
function parseMarketCredibilityPanel(data) {
	const panel = parseMarketCredibility(data);
	if ([
		panel.gap,
		panel.rareGradeLevel,
		panel.cancelPenalty,
		panel.used,
		panel.remaining
	].some((n) => n !== void 0 && (!Number.isSafeInteger(n) || n < 0)) || panel.hasHistory !== void 0 && typeof panel.hasHistory !== "boolean" || panel.used === void 0 !== (panel.remaining === void 0)) throw new Error("信誉明细不完整");
	return panel;
}

//#endregion
export { parseMarketCredibility, parseMarketCredibilityPanel };