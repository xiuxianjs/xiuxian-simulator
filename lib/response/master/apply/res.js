import { FormatGui } from "../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice } from "../../middlewareReply.js";
import { parseMasterTargetAction } from "../../../api/bot/master-actions.js";
import { masterRecoveryTips } from "../../masterRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseTargetSuggestions, targetSuggestionsBubble } from "../../targetSuggestions.js";
import { masterMentionBid, parseApplyMasterCommand } from "../../../utils/masterCommand.js";
import { applicationStatus, back, bindingLines } from "../applicationView.js";
import { Format, onResponse, useEvent, useMention } from "alemonjs";

//#region src/response/master/apply/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const [mention] = useMention();
	const bid = e.UserId;
	const isPrivate = e.isPrivate ?? false;
	const send = async (text, usage = false, advice = masterRecoveryTips("master.apply", text), buttons = [], facts = []) => {
		const status = usage ? "选择师父" : applicationStatus(text);
		const md = Format.createMarkdown().addText("状态：" + status).addNewline().addText(text);
		for (const line of facts) md.addNewline().addText(line);
		if (status === "结果待核对") md.addNewline().addText("请核对师门关系和原回执，避免重复申请。");
		appendMiddlewareAdvice(md, advice);
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: "拜师申请",
			content: md,
			footer: [buttons.filter((b) => b.command !== back.command), [back]]
		}));
	};
	const targetBid = await masterMentionBid(mention);
	try {
		const result = await runRobotBusiness(e, "master.apply", {
			suggestTargets: true,
			targetArg: parseApplyMasterCommand(e.MessageText || "") ?? "",
			...targetBid ? { targetBid } : {}
		}, (value) => parseTargetSuggestions(value, (raw) => parseMasterTargetAction(raw, "拜师")), next, adviceRenderer((reply) => send(reply.text, false, reply.advice, reply.buttons)));
		if (result.handled) return;
		if (result.data.mode === "suggestions") {
			await message.send(targetSuggestionsBubble(e, "拜师", result.data.ids, result.data.reason, void 0, [back]));
			return;
		}
		if (result.data.result.outcome === "usage") {
			await send("使用方法：拜师 <师父UID|@目标>", true);
			return;
		}
		const receipt = result.data.result;
		await send(receipt.message, false, [], [], receipt.binding ? bindingLines(receipt.binding) : ["师父 UID：" + receipt.targetUid]);
	} catch {
		await send("暂时无法确认申请结果。");
	}
});

//#endregion
export { res_default as default };