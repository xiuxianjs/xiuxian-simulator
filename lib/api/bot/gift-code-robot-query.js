import { extractCode } from "../../response/redeemCode/claim/command.js";
import { parseGiftCodeRedeemResult } from "./gift-code-redeem.js";

//#region src/api/bot/gift-code-robot-query.ts
function giftCodeArguments(text) {
	return { code: extractCode(text).replace(/\s+/g, "").trim().toUpperCase() };
}
function parseRobotGiftCode(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("礼包码响应不完整");
	const row = value;
	if (row.outcome === "usage") return { code: "NO_CODE" };
	if (row.outcome !== "result" || row.kind !== "custom") throw new Error("礼包码响应不完整");
	const data = parseGiftCodeRedeemResult(row.data, "礼包码兑换");
	const receipt = row.data;
	const emailId = receipt.emailId;
	if (receipt.status !== void 0 && receipt.status !== "SUCCEEDED") throw new Error("礼包码兑换结果未确认");
	if (emailId !== void 0 && (typeof emailId !== "number" || !Number.isSafeInteger(emailId) || emailId <= 0)) throw new Error("礼包码邮件编号无效");
	if (data.message !== "兑换成功，奖励已发送至邮件") throw new Error("礼包码兑换结果未确认");
	return {
		code: "CUSTOM_SUCCESS",
		displayMsg: data.message,
		rewardSummary: data.rewardSummary,
		emailId
	};
}
function parseRobotGiftHub(value) {
	if (!value || typeof value !== "object" || Array.isArray(value) || value.outcome !== "menu") throw new Error("兑换码入口响应不完整");
	const pending = value.hasPendingRewards;
	return {
		outcome: "menu",
		...typeof pending === "boolean" ? { hasPendingRewards: pending } : {}
	};
}

//#endregion
export { giftCodeArguments, parseRobotGiftCode, parseRobotGiftHub };