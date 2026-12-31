import { parseRobotActivityClaimAll } from "../../api/bot/activity-points-robot.js";

//#region src/response/activityPoints/rewardReceipt.ts
function claimStatus(text) {
	if (text.includes("已领取")) return "已领取";
	if (text.includes("未达到") || text.includes("活跃度不足")) return "未达条件";
	if (text.includes("没有可领取")) return "暂无可领";
	if (text.includes("请指定")) return "请选择奖励档位";
	if (text.includes("未找到") || text.includes("暂未开放")) return "暂不可领取";
	if (text.includes("领取处理中")) return "领取处理中";
	return "结果待核对";
}
function receiptFooter(title) {
	return [[{
		label: "查看任务",
		command: "/" + title,
		autoEnter: false
	}, {
		label: "今日待办",
		command: "/任务面板 待办",
		autoEnter: false
	}], [{
		label: "返回更多",
		command: "/更多",
		autoEnter: false
	}]];
}
function periodReceipt(value, title) {
	const unknown = {
		title,
		lines: ["结果待核对，请查看活跃进度。"]
	};
	if (!value || typeof value !== "object" || !("state" in value)) return unknown;
	if (value.state === "empty") return {
		title,
		lines: ["暂无可领 · 当前没有可领取的奖励。"]
	};
	if (value.state !== "settled" || !("receipt" in value)) return unknown;
	try {
		const result = parseRobotActivityClaimAll(value.receipt);
		const format = (rewards) => rewards.map((item) => `${item.name}×${item.amount}`).join("、");
		return {
			title,
			lines: [
				result.partial ? "状态：部分已领取" : "状态：领取成功",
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
export { claimStatus, combinedReceipt, receiptFooter };