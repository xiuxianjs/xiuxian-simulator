//#region src/api/bot/newcomer-activity.ts
/** v2 success only contains the committed reward summary, including zero values. */
function parseRobotNewcomerTaskReward(value) {
	const data = value;
	if (!data || !Number.isSafeInteger(data.spiritCrystal) || !Number.isSafeInteger(data.vipExpYuan)) throw new Error("新人任务领奖响应不完整");
	const count = data.claimedCount;
	if (count !== void 0 && (typeof count !== "number" || !Number.isSafeInteger(count) || count < 1)) throw new Error("新人任务批领奖励档数无效");
	return {
		...count === void 0 ? {} : { claimedCount: count },
		spiritCrystal: data.spiritCrystal,
		vipExpYuan: data.vipExpYuan
	};
}

//#endregion
export { parseRobotNewcomerTaskReward };