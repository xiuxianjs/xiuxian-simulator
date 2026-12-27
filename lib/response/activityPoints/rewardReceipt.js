import { parseRobotActivityClaimAll } from "../../api/bot/activity-points-robot.js";

//#region src/response/activityPoints/rewardReceipt.ts
function periodReceipt(value, title) {
	const unknown = {
		title,
		lines: ["结果待核对，请查看活跃进度。"]
	};
	if (!value || typeof value !== "object" || !("state" in value)) return unknown;
	if (value.state === "empty") return {
		title,
		lines: ["当前没有可领取的奖励。"]
	};
	if (value.state !== "settled" || !("receipt" in value)) return unknown;
	try {
		const result = parseRobotActivityClaimAll(value.receipt);
		const format = (rewards) => rewards.map((item) => `${item.name}×${item.amount}`).join("、");
		return {
			title,
			lines: [
				...result.taskRewards.length ? [`任务奖励：${format(result.taskRewards)}`] : [],
				...result.claimed.map((item) => `${item.requiredPoints}点：${format(item.rewards)}`),
				...result.partial ? ["部分已领，剩余奖励请核对进度。"] : []
			]
		};
	} catch {
		return unknown;
	}
}
function combinedReceipt(value) {
	const data = value && typeof value === "object" ? value : {};
	return [periodReceipt("daily" in data ? data.daily : null, "日常活跃"), periodReceipt("weekly" in data ? data.weekly : null, "周常活跃")];
}

//#endregion
export { combinedReceipt };