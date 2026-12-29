import { FormatGui, createQuoteMarkdown } from "../../../utils/messageHelper.js";
import { getCommandBusinessErrorMessage } from "../../../utils/commandError.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { claimReceipts } from "../claimReceipts.js";
import { parseBackendNewcomerRechargeClaim } from "../../../api/bot/newcomer-recharge-claim.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { Format, logger, onResponse, useEvent } from "alemonjs";

//#region src/response/recharge/newcomerClaim/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, parentNext] = useEvent();
	const bid = e?.UserId;
	const frame = {
		isPrivate: e.isPrivate ?? false,
		bid,
		title: "新人返利",
		footer: [
			{
				label: "返回新人返利",
				command: "/新人返利",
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
		]
	};
	const feedback = async (reason) => {
		const text = reason.split("\n\n")[0];
		const unknown = /暂未确认|领取失败|响应不完整|暂时不可用|超时|待核对|查询失败/.test(text);
		const state = unknown ? "结果待核对" : /已过新人期|活动已结束/.test(text) ? "活动已结束" : text.includes("已领取") ? "已领取" : /没有可领取|充值不足|尚未解锁/.test(text) ? "暂无可领" : "领取未完成";
		const detail = unknown ? "领取结果暂未确认，请返回新人返利核对，避免重复提交。" : text;
		await message.send(FormatGui({
			...frame,
			content: Format.createMarkdown().addText("状态：" + state).addNewline().addText(detail)
		}));
	};
	let data;
	try {
		const response = await runRobotBusiness(e, "recharge.newcomer-claim", { input: e.MessageText ?? "" }, (value) => claimReceipts(value, /全部\s*$/.test(e.MessageText ?? ""), parseBackendNewcomerRechargeClaim), parentNext, (reply) => feedback(reply.text));
		if (response.handled) return;
		data = response.data;
		if (new Set(data.map((row) => row.dayIndex)).size !== data.length || data.some((row) => !row.rewardText.trim())) throw new Error("新人返利领取响应不完整");
	} catch (error) {
		logger.error("领取新人狂欢奖励失败:", error);
		await feedback(getCommandBusinessErrorMessage(error) ?? "领取结果暂未确认");
		return;
	}
	const content = Format.createMarkdown().addText(`结果：已领取 ${data.length} 天新人返利`).addNewline();
	for (const row of data) content.addBlockquote(createQuoteMarkdown([`第${row.dayIndex}天 · 已领取`, `获得：${row.rewardText}`]));
	await message.send(FormatGui({
		...frame,
		content
	}));
});

//#endregion
export { res_default as default };