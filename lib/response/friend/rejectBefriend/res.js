import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseBackendFriendReject } from "../../../api/bot/friend-request-reject.js";
import { parseGuardedSocialAction } from "../../../api/bot/social-robot-query.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { sendFifthLayerLockedPage } from "../../access/fifthLayerView.js";
import { friendActionReceipt } from "../actionReceipt.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/friend/rejectBefriend/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const receipt = friendActionReceipt(e, "friends.reject", "拒绝结交");
	const { frame } = receipt;
	const input = (e.MessageText?.trim() ?? "").match(/^[!！/#＃]?拒绝结交\s+(\d+)$/)?.[1]?.trim() ?? "";
	const id = input ? parseInt(input, 10) : null;
	const args = { requestId: id === null ? "" : id.toString() };
	let result;
	try {
		result = await runRobotBusiness(e, "friends.reject", args, (value) => parseGuardedSocialAction(value, parseBackendFriendReject), next, receipt.render, void 0, receipt.handleError);
	} catch {
		await receipt.pending();
		return;
	}
	if (result.handled) return;
	const { access, data } = result.data;
	if (!access.ok || data?.outcome === "locked") {
		sendFifthLayerLockedPage({
			bid: frame.bid,
			isPrivate: frame.isPrivate,
			message,
			title: frame.title,
			realmName: data?.realmName ?? access.realmName
		});
		return;
	}
	if (!input && data === null) {
		await receipt.usage();
		return;
	}
	if (data?.outcome === "not_found" || data?.outcome === "processed") {
		await receipt.render({
			title: frame.title,
			heading: "",
			text: data.outcome === "not_found" ? "申请不存在" : "该申请已处理或已过期",
			buttons: [],
			advice: []
		});
		return;
	}
	if (data?.outcome !== "rejected" || id === null || !Number.isSafeInteger(id) || id <= 0) {
		await receipt.pending();
		return;
	}
	await message.send(buildBubble({
		...frame,
		status: "done",
		sections: [{ lines: [
			"状态：已拒绝申请。",
			`已拒绝「${data.listed ? data.fromUserName ?? "未知用户" : "对方"}」的结交申请`,
			`申请编号：${id}`,
			"说明：本次申请已结束。"
		] }],
		footer: receipt.footer
	}));
});

//#endregion
export { res_default as default };