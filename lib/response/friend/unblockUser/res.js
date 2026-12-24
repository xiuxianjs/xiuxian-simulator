import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseBackendUnblock } from "../../../api/bot/blocklist-removal.js";
import { parseGuardedSocialAction } from "../../../api/bot/social-robot-query.js";
import { friendRecoveryTips } from "../../friendRecovery.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { sendFifthLayerLockedPage } from "../../access/fifthLayerView.js";
import { backToFriends } from "../queryView.js";
import { backToBlocklist, friendActionReceipt } from "../actionReceipt.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/friend/unblockUser/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const receipt = friendActionReceipt(e, "friends.unblock", "取消拉黑");
	const { frame } = receipt;
	const input = (e.MessageText?.trim() ?? "").match(/^[!！/#＃]?取消拉黑\s+(.+)$/)?.[1]?.trim() ?? "";
	const numeric = /^[+-]?\d+$/.test(input);
	const args = !input ? {} : numeric ? { recordId: (numeric ? parseInt(input, 10) : NaN).toString() } : { exactName: input };
	let result;
	try {
		result = await runRobotBusiness(e, "friends.unblock", args, (value) => parseGuardedSocialAction(value, parseBackendUnblock), next, receipt.render, void 0, receipt.handleError);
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
		const reason = "使用方法：取消拉黑 <记录ID或玩家名称>";
		await message.send(buildBubble({
			...frame,
			sections: [{
				lines: [
					"状态：请选择黑名单记录。",
					reason,
					...friendRecoveryTips("friends.unblock", reason).map((tip) => tip.description)
				],
				actions: [backToBlocklist]
			}],
			footer: [[backToFriends]]
		}));
		return;
	}
	if (input && data?.outcome === "removed") {
		const text = `已将${data.name ?? "该用户"}移出黑名单`;
		await message.send(buildBubble({
			...frame,
			status: "done",
			sections: [{
				lines: [
					"状态：已解除拉黑。",
					text,
					...friendRecoveryTips("friends.unblock", text).map((tip) => tip.description)
				],
				actions: data.blockedUserId && Number.isSafeInteger(data.blockedUserId) ? [{
					label: "查看信息",
					command: `/查看信息 ${data.blockedUserId}`
				}] : void 0
			}],
			footer: receipt.footer
		}));
		return;
	}
	const reasons = {
		not_found: numeric ? "该记录不存在" : "该用户不在黑名单中",
		not_blocked: "该用户不在黑名单中",
		failed: "操作失败，请稍后再试"
	};
	if (data && data.outcome !== "removed") {
		await receipt.render({
			title: frame.title,
			heading: "",
			text: reasons[data.outcome],
			buttons: [],
			advice: []
		});
		return;
	}
	await receipt.pending();
});

//#endregion
export { res_default as default };