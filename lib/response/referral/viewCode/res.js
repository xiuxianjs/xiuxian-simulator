import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { FormatGui } from "../../../utils/messageHelper.js";
import { buildBubble } from "../../presentation/bubble.js";
import { getCommandBusinessErrorMessage } from "../../../utils/commandError.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice, sendMiddlewareReply } from "../../middlewareReply.js";
import { referralRecoveryTips } from "../../referralRecovery.js";
import { withBusinessRecovery } from "../../businessRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseRobotReferralCode } from "../../../api/bot/referral-robot-query.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/referral/viewCode/res.ts
const back = {
	label: "返回仙缘与供奉",
	command: "/更多 权益与充值"
};
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const frame = {
		isPrivate: isPrivateEvent(e),
		bid: e.UserId,
		title: "邀请码",
		bar: false
	};
	const renderRefusal = (reply) => sendMiddlewareReply(e, {
		...reply,
		title: frame.title,
		buttons: [...reply.buttons, ...!reply.buttons.some((button) => button.command === back.command) ? [back] : []]
	}, "footer-only", true);
	const renderFailure = async () => {
		const content = Format.createMarkdown().addText("状态：查询邀请码信息失败，请稍后再试");
		appendMiddlewareAdvice(content, referralRecoveryTips("referral.code", "查询邀请码信息失败，请稍后再试"));
		await message.send(FormatGui({
			...frame,
			content,
			footer: [[{
				label: "重新查看",
				command: "/邀请码"
			}], [back]]
		}));
	};
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "referral.code", {}, parseRobotReferralCode, next, adviceRenderer(renderRefusal), void 0, async (error) => {
			const reason = getCommandBusinessErrorMessage(error);
			if (reason === void 0) return false;
			await renderRefusal(withBusinessRecovery("referral.code", {
				title: frame.title,
				heading: "",
				text: reason,
				advice: [],
				buttons: []
			}));
			return true;
		});
	} catch {
		await renderFailure();
		return;
	}
	if (loaded.handled) return;
	const result = loaded.data;
	await message.send(buildBubble({
		...frame,
		sections: [
			{
				lines: [
					`状态：${result.pendingRewards > 0 ? "有邀请奖励待领取" : "暂无待领取邀请奖励"}`,
					`我的邀请码：${result.referralCode}`,
					`累计邀请：${result.inviteCount} 人`,
					result.inviteLimit === null ? "邀请人数无上限" : `邀请人数上限：${result.inviteLimit} 人`,
					`待领取奖励：${result.pendingRewards}条`,
					`分享给新人：/绑定邀请码 ${result.referralCode}`
				],
				actions: result.pendingRewards > 0 ? [{
					label: "领取奖励",
					command: "/领取邀请奖励"
				}] : void 0
			},
			{
				title: "邀请进度",
				lines: ["说明：查看已邀请道友及成长奖励。"],
				actions: [{
					label: "我邀请的道友",
					command: "/我的邀请"
				}]
			},
			{
				title: "奖励规则",
				lines: [],
				actions: [
					{
						label: "人数奖励",
						command: "/邀请人数奖励"
					},
					{
						label: "VIP奖励",
						command: "/邀请VIP奖励"
					},
					{
						label: "境界奖励",
						command: "/邀请境界奖励"
					}
				]
			}
		],
		footer: [[back]]
	}));
});

//#endregion
export { res_default as default };