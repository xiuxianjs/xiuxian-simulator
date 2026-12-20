import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseBackendFriendWorkflow } from "../../../api/bot/social-workflows.js";
import { friendRecoveryTips } from "../../friendRecovery.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseTargetSuggestions, targetSuggestionsBubble } from "../../targetSuggestions.js";
import { sendFifthLayerLockedPage } from "../../access/fifthLayerView.js";
import { backToFriends } from "../queryView.js";
import { friendActionReceipt } from "../actionReceipt.js";
import { onResponse, useEvent, useMention } from "alemonjs";

//#region src/response/friend/befriend/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [mention] = useMention();
	const [, next] = useEvent();
	const receipt = friendActionReceipt(e, "friends.request", "结交好友");
	const { frame } = receipt;
	const match = (e.MessageText?.trim() ?? "").match(/^[!！/#＃]?结交\s+(\d+)$/);
	const number = match ? parseInt(match[1], 10) : null;
	const parsedTargetUid = number === null ? null : isNaN(number) || number <= 0 ? -1 : number;
	const mentioned = parsedTargetUid === null ? await mention.findOne() : null;
	const targetBid = mentioned?.count && mentioned.data?.UserId ? mentioned.data.UserId : null;
	const selector = parsedTargetUid && parsedTargetUid > 0 ? { targetUid: String(parsedTargetUid) } : targetBid ? { targetBid } : {};
	let result;
	try {
		result = await runRobotBusiness(e, "friends.request", {
			...selector,
			suggestTargets: true
		}, (value) => parseTargetSuggestions(value, (raw) => parseBackendFriendWorkflow(raw, "request")), next, receipt.render, void 0, receipt.handleError);
	} catch {
		await receipt.pending();
		return;
	}
	if (result.handled) return;
	if (result.data.mode === "suggestions") {
		await message.send(targetSuggestionsBubble(e, "结交", result.data.ids, result.data.reason, void 0, [[backToFriends]]));
		return;
	}
	const data = result.data.result;
	if (data.outcome === "locked") {
		sendFifthLayerLockedPage({
			bid: frame.bid,
			isPrivate: frame.isPrivate,
			message,
			title: frame.title,
			realmName: data.realmName ?? "未知"
		});
		return;
	}
	if (data.outcome === "result") {
		if (!data.request?.success || !Number.isSafeInteger(data.request.requestId) || data.request.requestId <= 0) {
			await receipt.pending();
			return;
		}
		const uid = data.target?.id;
		await message.send(buildBubble({
			...frame,
			status: "done",
			sections: [{
				lines: [
					"状态：结交申请已发送。",
					`已向「${data.request.targetName}」发送结交申请，等待对方同意`,
					...uid ? [`道友编号：${uid}`] : [],
					`申请编号：${data.request.requestId}`,
					"申请有效期：1小时"
				],
				actions: Number.isSafeInteger(uid) && uid && uid > 0 ? [{
					label: "查看信息",
					command: `/查看信息 ${uid}`
				}] : void 0
			}],
			footer: receipt.footer
		}));
		return;
	}
	const reason = parsedTargetUid === -1 ? "请输入有效的UID，或直接 @目标" : "使用方法：结交 <UID|@目标>";
	await message.send(buildBubble({
		...frame,
		sections: [{
			lines: [
				"状态：请选择结交对象。",
				reason,
				...friendRecoveryTips("friends.request", reason).map((tip) => tip.description)
			],
			actions: [{
				label: "随机好友",
				command: "/随机好友"
			}, {
				label: "输入道友编号",
				command: "/结交 ",
				autoEnter: false
			}]
		}],
		footer: receipt.footer
	}));
});

//#endregion
export { res_default as default };