import { parseCheckInHub } from "./checkin-hub.js";

//#region src/api/bot/checkin-robot-query.ts
function parseRobotNewcomerLogin(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("新人登录领奖响应不完整");
	const row = value;
	const { activityDay, deadline, claimedDays } = row;
	const progress = {};
	if (activityDay !== void 0 || deadline !== void 0 || claimedDays !== void 0) {
		if (typeof activityDay !== "number" || !Number.isSafeInteger(activityDay) || activityDay < 1 || activityDay > 14 || typeof deadline !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(deadline) || typeof claimedDays !== "number" || !Number.isSafeInteger(claimedDays) || claimedDays < 1 || claimedDays > 7) throw new Error("新人狂欢进度无效");
		Object.assign(progress, {
			activityDay,
			deadline,
			claimedDays
		});
	}
	if (row.code === "ALL_CLAIMED" || row.code === "NO_CLAIMABLE") {
		if (progress.claimedDays !== void 0 && row.code === "ALL_CLAIMED" !== (progress.claimedDays === 7)) throw new Error("新人狂欢领取状态不一致");
		return {
			code: row.code,
			...progress
		};
	}
	if (row.code !== "OK" || !row.data || typeof row.data !== "object" || Array.isArray(row.data)) throw new Error("新人登录领奖响应不完整");
	const d = row.data;
	if (typeof d.claimDay !== "number" || !Number.isSafeInteger(d.claimDay) || d.claimDay < 1 || d.claimDay > 7 || progress.activityDay !== void 0 && d.claimDay !== Math.min(progress.activityDay, 7) || typeof d.spiritCrystal !== "number" || !Number.isSafeInteger(d.spiritCrystal) || d.spiritCrystal < 0 || !Array.isArray(d.grantedItems) || !d.grantedItems.every((v) => typeof v === "string")) throw new Error("新人登录领奖响应不完整");
	return {
		code: "OK",
		...progress,
		data: {
			claimDay: d.claimDay,
			spiritCrystal: d.spiritCrystal,
			grantedItems: d.grantedItems
		}
	};
}

//#endregion
export { parseCheckInHub, parseRobotNewcomerLogin };