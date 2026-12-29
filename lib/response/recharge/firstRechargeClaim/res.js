import { FormatGui, createQuoteMarkdown } from "../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { claimReceipts } from "../claimReceipts.js";
import { parseRobotFirstRechargeClaim } from "../../../api/bot/first-recharge-claim.js";
import { issuedRewardText } from "../../../utils/issuedRewardText.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { Format, logger, onResponse, useEvent } from "alemonjs";

//#region src/response/recharge/firstRechargeClaim/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const footer = [
		{
			label: "返回首充奖励",
			command: "/礼包奖励",
			autoEnter: false
		},
		{
			label: "返回权益",
			command: "/我的权益",
			autoEnter: false
		},
		{
			label: "返回充值",
			command: "/充值",
			autoEnter: false
		}
	];
	const [, parentNext] = useEvent();
	const bid = e.UserId;
	const isPrivate = e.isPrivate ?? false;
	const feedback = async (reason) => {
		const text = reason.split("\n\n")[0];
		const unknown = /暂未确认|领取失败|响应不完整|暂时不可用|超时|待核对/.test(text);
		const state = unknown ? "结果待核对" : text.includes("已领取") ? "已领取" : text.includes("没有可领取") ? "暂无可领" : text.includes("尚未解锁") ? "未解锁" : "领取未完成";
		const detail = unknown ? "领取结果暂未确认，请返回首充奖励核对，避免重复提交。" : text;
		await message.send(FormatGui({
			footer,
			isPrivate,
			bid,
			title: "首充奖励",
			content: Format.createMarkdown().addText("状态：" + state).addNewline().addText(detail)
		}));
	};
	const batch = /^[/!！#＃]?领取礼包奖励\s+全部(?:\s|$)/u.test(e.MessageText.trim());
	let claims;
	try {
		const result = await runRobotBusiness(e, "recharge.first-claim", { input: e.MessageText ?? "" }, (value) => claimReceipts(value, batch, parseRobotFirstRechargeClaim), parentNext, (reply) => feedback(reply.text));
		if (result.handled) return;
		claims = result.data;
		if (claims.some((claim) => !claim.issued.length) || new Set(claims.map((claim) => claim.tierYuan)).size !== claims.length) throw new Error("首充领取响应不完整");
	} catch (error) {
		logger.error("领取礼包奖励失败:", error);
		await feedback("领取结果暂未确认");
		return;
	}
	const content = Format.createMarkdown();
	if (batch) content.addText(`结果：已领取 ${claims.length} 档首充奖励`).addNewline();
	for (const data of claims) {
		const title = batch ? `${data.tierYuan} 元档 · 已到账` : `结果：已领取 ${data.tierYuan} 元档`;
		content.addBlockquote(createQuoteMarkdown([title, `奖励：${issuedRewardText(data.issued)}`]));
	}
	await message.send(FormatGui({
		footer,
		isPrivate,
		bid,
		title: "首充奖励",
		content
	}));
});

//#endregion
export { res_default as default };