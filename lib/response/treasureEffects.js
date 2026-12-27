//#region src/response/treasureEffects.ts
/** Keep treasure prose and actual gains separate from the ordinary receipt. */
function appendTreasureEffects(md, notices) {
	for (const notice of notices ?? []) {
		md.addNewline().addNewline().addText(notice.description);
		for (const benefit of notice.benefits) md.addNewline().addBold(benefit);
	}
}
function treasureExperienceRateLines(notice) {
	return (notice.experienceBonusBP ?? []).map((bp) => `「宝物」${notice.name}：基础修为 +${bp / 100}%`);
}
function compactTreasureEffects(notices) {
	return (notices ?? []).flatMap((notice) => {
		const effects = notice.benefits.filter((benefit) => !/^额外获得 修为×\d+$/.test(benefit)).map((benefit) => benefit.replace(/^额外获得\s*/, ""));
		return [...treasureExperienceRateLines(notice), ...effects.length ? [`「宝物」${notice.name}：${effects.join(" · ")}`] : []];
	});
}
function appendCompactTreasureEffects(md, notices) {
	for (const line of compactTreasureEffects(notices)) md.addNewline().addText(line);
}

//#endregion
export { appendCompactTreasureEffects, appendTreasureEffects, compactTreasureEffects, treasureExperienceRateLines };