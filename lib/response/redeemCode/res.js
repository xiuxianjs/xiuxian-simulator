import { isPrivateEvent } from "../../utils/privateEvent.js";
import { FormatGui } from "../../utils/messageHelper.js";
import { buildBubble } from "../presentation/bubble.js";
import { getCommandBusinessErrorMessage } from "../../utils/commandError.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { appendMiddlewareAdvice } from "../middlewareReply.js";
import { parseRobotGiftHub } from "../../api/bot/gift-code-robot-query.js";
import { giftCodeRecoveryTips } from "../giftCodeRecovery.js";
import { selects } from "../config.js";
import { adviceRenderer } from "../feedbackRenderer.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { giftBack, giftInput, giftMail, giftRequirements } from "./view.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/redeemCode/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const frame = {
		isPrivate: isPrivateEvent(e),
		bid: e.UserId,
		title: "兑换码"
	};
	const failure = async (reason = "兑换码入口加载失败，请稍后再试") => {
		const content = Format.createMarkdown().addText(`状态：${reason}`);
		appendMiddlewareAdvice(content, giftCodeRecoveryTips("gift-codes.hub", reason));
		await message.send(FormatGui({
			...frame,
			content,
			footer: [[{
				label: "重试",
				command: "/兑换码"
			}], [giftBack]]
		}));
	};
	let pending;
	try {
		const loaded = await runRobotBusiness(e, "gift-codes.hub", {}, parseRobotGiftHub, next, adviceRenderer(async (reply) => {
			await failure(reply.text === "入口暂不可用" ? reply.text : void 0);
		}), void 0, async (error) => {
			const reason = getCommandBusinessErrorMessage(error);
			if (reason === void 0) return false;
			await failure(reason === "入口暂不可用" ? reason : void 0);
			return true;
		});
		if (loaded.handled) return;
		pending = loaded.data.hasPendingRewards;
	} catch {
		await failure();
		return;
	}
	await message.send(buildBubble({
		...frame,
		sections: [
			{
				lines: ["状态：请选择兑换方式。", ...giftRequirements],
				actions: [giftInput]
			},
			{
				title: "邀请奖励",
				lines: [pending === void 0 ? "请到我的邀请核对奖励进度" : pending ? "有奖励可领，包含所有达标好友" : "暂无可领取的邀请奖励"],
				actions: pending ? [{
					label: "一键领取邀请奖励",
					command: "/领取邀请奖励"
				}] : [{
					label: "我的邀请",
					command: "/我的邀请"
				}]
			},
			{
				title: "公测预约",
				lines: ["说明：公测预约登记与查看。"]
			}
		],
		footer: [[giftMail], [giftBack]]
	}));
});

//#endregion
export { res_default as default };