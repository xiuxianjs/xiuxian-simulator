import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { FormatGui } from "../../../utils/messageHelper.js";
import { buildBubble } from "../../presentation/bubble.js";
import { getCommandBusinessErrorMessage } from "../../../utils/commandError.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice, sendMiddlewareReply } from "../../middlewareReply.js";
import { giftCodeArguments, parseRobotGiftCode } from "../../../api/bot/gift-code-robot-query.js";
import { giftCodeRecoveryTips } from "../../giftCodeRecovery.js";
import { withBusinessRecovery } from "../../businessRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { giftEntry, giftInput, giftMail, giftRefusal, giftRequirements } from "../view.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/redeemCode/claim/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const frame = {
		isPrivate: isPrivateEvent(e),
		bid: e.UserId,
		title: "礼包码"
	};
	const renderFailure = async (reply) => {
		if (reply.quote || reply.blocks?.length || reply.rawLines || reply.nav || reply.treasureEffects || reply.shortages?.length) {
			await sendMiddlewareReply(e, {
				...reply,
				title: frame.title,
				buttons: [...reply.buttons.filter((button) => button.command !== giftEntry.command), giftEntry]
			}, "footer", true);
			return;
		}
		const { text, status } = giftRefusal(reply.text);
		const content = Format.createMarkdown().addText(`状态：${status}。`).addNewline().addText(text);
		for (const advice of giftCodeRecoveryTips("gift-codes.redeem", text)) content.addNewline().addBlockquote(Format.createMarkdown().addText(advice.description));
		appendMiddlewareAdvice(content, reply.advice.filter((tip) => tip.command !== giftEntry.command && tip.command !== giftMail.command));
		await message.send(FormatGui({
			...frame,
			content,
			footer: [[giftMail], [giftEntry]]
		}));
	};
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "gift-codes.redeem", giftCodeArguments(e.MessageText ?? ""), parseRobotGiftCode, next, adviceRenderer(renderFailure), void 0, async (error) => {
			const reason = getCommandBusinessErrorMessage(error);
			if (reason === void 0) return false;
			await renderFailure(withBusinessRecovery("gift-codes.redeem", {
				title: frame.title,
				heading: "",
				text: reason,
				buttons: [],
				advice: []
			}));
			return true;
		});
	} catch {
		await renderFailure({
			title: frame.title,
			heading: "",
			text: "礼包码兑换结果待核对，请查看邮件。",
			buttons: [],
			advice: []
		});
		return;
	}
	if (loaded.handled) return;
	const result = loaded.data;
	if (result.code === "NO_CODE") {
		await message.send(buildBubble({
			...frame,
			sections: [{
				lines: [
					"状态：请输入礼包码。",
					"使用 /礼包码 <真实兑换码> 兑换奖励",
					...giftRequirements,
					"说明：示例文本不是可领取的礼包。"
				],
				actions: [giftInput]
			}],
			footer: [[giftMail], [giftEntry]]
		}));
		return;
	}
	const mail = result.emailId ? {
		label: "查看礼包邮件",
		command: `/查看邮件 ${result.emailId}`
	} : giftMail;
	await message.send(buildBubble({
		...frame,
		status: "done",
		sections: [{
			lines: [
				"状态：兑换成功。",
				result.displayMsg,
				"领取方式：打开邮件领取附件。"
			],
			actions: [mail]
		}, ...result.rewardSummary.length ? [{
			title: "邮件奖励",
			lines: result.rewardSummary.map((reward) => `奖励：${reward}`)
		}] : []],
		footer: [...result.emailId ? [[giftMail]] : [], [giftEntry]]
	}));
});

//#endregion
export { res_default as default };