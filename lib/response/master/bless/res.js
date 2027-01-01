import { FormatGui } from "../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice } from "../../middlewareReply.js";
import { parseMasterTargetAction } from "../../../api/bot/master-actions.js";
import { masterMentionBid, parseBlessMasterCommand } from "../../../utils/masterCommand.js";
import { masterRecoveryTips } from "../../masterRecovery.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { footer, trainingFeedback } from "../trainingView.js";
import { Format, onResponse, useEvent, useMention } from "alemonjs";

//#region src/response/master/bless/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const [mention] = useMention();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const parsed = parseBlessMasterCommand(e.MessageText || "");
	const targetBid = await masterMentionBid(mention);
	let data;
	try {
		const loaded = await runRobotBusiness(e, "master.bless", {
			targetArg: parsed ?? "",
			...targetBid ? { targetBid } : {}
		}, (value) => parseMasterTargetAction(value, "赐福"), next, trainingFeedback(e, "赐福"));
		if (loaded.handled) return;
		data = loaded.data;
	} catch {
		message.send(FormatGui({
			isPrivate,
			bid,
			title: "赐福",
			content: Format.createMarkdown().addText("状态：结果待核对，查看今日次数和原回执。"),
			footer
		}));
		return;
	}
	if (data.outcome === "usage") {
		const md = Format.createMarkdown();
		md.addText("满足出师条件后，培养收益关闭。").addNewline();
		md.addText("使用方法：赐福 <徒弟UID|@目标>");
		appendMiddlewareAdvice(md, masterRecoveryTips("master.bless", "使用方法：赐福"));
		md.addNewline();
		md.addText("消耗：元力丹×1");
		md.addNewline();
		md.addText(data.blessingLine ?? "徒弟获得 12 小时修为加成");
		md.addNewline();
		md.addText("师门互动 +1 次");
		message.send(FormatGui({
			isPrivate,
			bid,
			title: "【赐福】",
			content: md,
			footer
		}));
		return;
	}
	const md = Format.createMarkdown();
	md.addText(data.message);
	message.send(FormatGui({
		isPrivate,
		bid,
		title: "赐福",
		content: md,
		footer
	}));
});

//#endregion
export { res_default as default };