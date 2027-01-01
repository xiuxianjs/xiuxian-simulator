//#region src/api/bot/onboarding.ts
function parseOnboarding(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("教学状态响应不完整");
	const row = value;
	const lines = (v) => Array.isArray(v) && v.every((line) => typeof line === "string");
	if (![
		"absent",
		"active",
		"soft",
		"completed",
		"exited"
	].includes(String(row.status)) || row.outcome !== void 0 && (typeof row.outcome !== "string" || ![
		"success",
		"pending",
		"defeat",
		"partial",
		"refused",
		"stale",
		"unlisted"
	].includes(row.outcome)) || row.screen !== void 0 && (typeof row.screen !== "string" || !/^(checkin|chapter|explore_[0-3]|farm|retry|realm|break|battle|breakthrough_done)$/.test(row.screen)) || row.recoveredFirstBattle !== void 0 && row.recoveredFirstBattle !== "success" && row.recoveredFirstBattle !== "defeat" || row.firstBattleResult !== void 0 && typeof row.firstBattleResult !== "boolean" || row.stars !== void 0 && (!Number.isInteger(row.stars) || Number(row.stars) < 0 || Number(row.stars) > 3) || row.blockReason !== void 0 && (typeof row.blockReason !== "string" || !/^[a-z_]{1,48}$/.test(row.blockReason)) || typeof row.phase !== "string" || typeof row.title !== "string" || !Number.isSafeInteger(row.version) || Number(row.version) < 0 || row.choiceBound !== void 0 && typeof row.choiceBound !== "boolean" || row.choiceBound === true && (row.status !== "completed" || Number(row.version) < 1) || !lines(row.lines) || !lines(row.feedback) || row.resumeFrom !== void 0 && (typeof row.resumeFrom !== "string" || ![
		"active",
		"exited",
		"soft"
	].includes(row.resumeFrom)) || row.checkinAtMs !== void 0 && (!Number.isSafeInteger(row.checkinAtMs) || Number(row.checkinAtMs) <= 0) || row.lossStreak !== void 0 && (!Number.isSafeInteger(row.lossStreak) || Number(row.lossStreak) < 0) || row.battleStage !== void 0 && (typeof row.battleStage !== "string" || !/^1-[1-9]\d{0,3}$/.test(row.battleStage)) || row.pendingChoice !== void 0 && row.pendingChoice !== "claim" && row.pendingChoice !== "defeat" || row.decisionFrom !== void 0 && row.decisionFrom !== "claim" && row.decisionFrom !== "defeat" || row.sinceCheckinMs !== void 0 && (!Number.isSafeInteger(row.sinceCheckinMs) || Number(row.sinceCheckinMs) < 0) || row.summary !== void 0 && !lines(row.summary) || row.branchMenu !== void 0 && (!row.branchMenu || typeof row.branchMenu !== "object" || Array.isArray(row.branchMenu) || !lines(row.branchMenu.lines) || !Array.isArray(row.branchMenu.items) || row.branchMenu.items.length > 128 || !row.branchMenu.items.every((item) => item && typeof item.id === "string" && typeof item.name === "string" && typeof item.description === "string" && typeof item.command === "string" && [...item.command].length <= 80 && typeof item.learned === "boolean")) || row.entries !== void 0 && (!Array.isArray(row.entries) || row.entries.length > 2 || !row.entries.every((entry) => entry && typeof entry.label === "string" && typeof entry.command === "string" && [...entry.command].length <= 80)) || !Array.isArray(row.actions) || row.actions.length > 2 || !row.actions.every((action) => action && typeof action === "object" && typeof action.label === "string" && typeof action.command === "string")) throw new Error("教学状态字段不完整");
	return row;
}

//#endregion
export { parseOnboarding };