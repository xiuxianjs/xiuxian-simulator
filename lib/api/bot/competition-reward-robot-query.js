//#region src/api/bot/competition-reward-robot-query.ts
function parseRobotCompetitionReward(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("宗门大比领奖响应不完整");
	const row = value;
	const rewards = row.rewards;
	if (rewards !== void 0 && (!Array.isArray(rewards) || !rewards.every((item) => item && typeof item.season === "string" && item.season && Number.isSafeInteger(item.amount) && item.amount >= 0 && typeof item.claimed === "boolean" && (item.rank === void 0 || Number.isSafeInteger(item.rank) && item.rank > 0)))) throw new Error("宗门大比奖励明细不完整");
	if (row.outcome === "records" && Array.isArray(rewards)) return {
		outcome: "records",
		rewards
	};
	const receipt = row.receipt;
	if (typeof row.message !== "string" || !receipt || Array.isArray(receipt) || receipt.code !== "SPIRIT_CRYSTAL" || !Number.isInteger(receipt.changeAmount) || Number(receipt.changeAmount) <= 0 || !Number.isInteger(receipt.beforeAmount) || !Number.isInteger(receipt.afterAmount) || typeof receipt.detail !== "string") throw new Error("宗门大比领奖响应不完整");
	if (Array.isArray(rewards) && (rewards.some((item) => !item.claimed) || rewards.reduce((sum, item) => sum + item.amount, 0) !== receipt.changeAmount)) throw new Error("宗门大比奖励明细与到账金额不一致");
	return {
		outcome: "claimed",
		message: row.message,
		receipt,
		rewards: Array.isArray(rewards) ? rewards : []
	};
}

//#endregion
export { parseRobotCompetitionReward };