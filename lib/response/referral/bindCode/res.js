import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseRobotReferralBind, referralBindArguments } from "../../../api/bot/referral-actions-robot-query.js";
import { backToReferral, referralRefusal } from "../receipt.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/referral/bindCode/res.ts
const bindRefusals = /* @__PURE__ */ new Set([
	"邀请码格式错误，请输入 tt-uid",
	"仅可在注册30天内绑定邀请码",
	"你已经绑定过邀请码了",
	"不能绑定自己的邀请码",
	"邀请码对应的玩家不存在",
	"该邀请人的邀请名额已满，无法绑定",
	"玩家不存在"
]);
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const args = referralBindArguments(e.MessageText ?? "");
	const frame = {
		isPrivate: isPrivateEvent(e),
		bid: e.UserId,
		title: "绑定邀请码"
	};
	const refusal = referralRefusal(e, "referral.bind", frame.title, (reason) => bindRefusals.has(reason.split("\n")[0]) ? "绑定未完成。" : "绑定结果待核对。");
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "referral.bind", args, parseRobotReferralBind, next, refusal.render, void 0, refusal.handleError);
	} catch {
		await refusal.fallback("本次绑定未获完整确认。");
		return;
	}
	if (loaded.handled) return;
	const result = loaded.data;
	if (result.code === "NO_CODE") {
		await message.send(buildBubble({
			...frame,
			sections: [{
				lines: [
					"状态：请输入邀请码。",
					"格式：/绑定邀请码 tt-用户ID",
					"限制：注册30天内可绑定一次，须使用邀请人的真实邀请码。"
				],
				actions: [{
					label: "输入邀请码",
					command: "/绑定邀请码 ",
					autoEnter: false
				}]
			}],
			footer: [[backToReferral]]
		}));
		return;
	}
	await message.send(buildBubble({
		...frame,
		status: "done",
		sections: [{ lines: [
			"状态：绑定成功。",
			result.displayMsg,
			"说明：绑定关系仅能建立一次。"
		] }],
		footer: [[backToReferral]]
	}));
});

//#endregion
export { res_default as default };