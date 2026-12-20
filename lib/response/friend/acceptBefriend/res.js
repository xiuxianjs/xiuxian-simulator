import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseBackendFriendMutation } from "../../../api/bot/friend-request-actions.js";
import { parseGuardedSocialAction } from "../../../api/bot/social-robot-query.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { sendFifthLayerLockedPage } from "../../access/fifthLayerView.js";
import { friendActionReceipt } from "../actionReceipt.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/friend/acceptBefriend/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const receipt = friendActionReceipt(e, "friends.accept", "同意结交");
	const { frame } = receipt;
	const input = (e.MessageText?.trim() ?? "").match(/^[!！/#＃]?同意结交\s+(\d+)$/)?.[1]?.trim() ?? "";
	const id = input ? parseInt(input, 10) : null;
	const args = { requestId: id === null ? "" : id.toString() };
	let result;
	try {
		result = await runRobotBusiness(e, "friends.accept", args, (value) => parseGuardedSocialAction(value, parseBackendFriendMutation), next, receipt.render, void 0, receipt.handleError);
	} catch {
		await receipt.pending();
		return;
	}
	if (result.handled) return;
	const { access, data } = result.data;
	if (!access.ok) {
		sendFifthLayerLockedPage({
			bid: frame.bid,
			isPrivate: frame.isPrivate,
			message,
			title: frame.title,
			realmName: access.realmName
		});
		return;
	}
	if (!input && data === null) {
		await receipt.usage();
		return;
	}
	if (data && !data.success && data.requestId === id && Number.isSafeInteger(id) && id !== null && id > 0) {
		await receipt.render({
			title: frame.title,
			heading: "",
			text: data.message,
			buttons: [],
			advice: []
		});
		return;
	}
	if (!data?.success || !Number.isSafeInteger(id) || id === null || id <= 0 || data.requestId !== id) {
		await receipt.pending();
		return;
	}
	await message.send(buildBubble({
		...frame,
		status: "done",
		sections: [{ lines: [
			"状态：已成为好友。",
			`已同意「${data.fromUserName}」的结交申请`,
			`申请编号：${data.requestId}`,
			"你们已成为好友。"
		] }],
		footer: receipt.footer
	}));
});

//#endregion
export { res_default as default };