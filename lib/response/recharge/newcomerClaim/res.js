import { FormatGui, createQuoteMarkdown } from "../../../utils/messageHelper.js";
import { BackendAPIError } from "../../../api/bot/client.js";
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
	const isPrivate = e.isPrivate ?? false;
	const feedback = async (text) => {
		await message.send(FormatGui({
			header: [{
				label: "新人返利",
				command: "/新人返利"
			}],
			isPrivate,
			bid,
			title: "新人返利",
			content: Format.createMarkdown().addText(text)
		}));
	};
	let data;
	try {
		const response = await runRobotBusiness(e, "recharge.newcomer-claim", { input: e.MessageText ?? "" }, (value) => claimReceipts(value, /全部\s*$/.test(e.MessageText ?? ""), parseBackendNewcomerRechargeClaim), parentNext, (reply) => feedback(reply.text));
		if (response.handled) return;
		data = response.data;
	} catch (error) {
		logger.error("领取新人狂欢奖励失败:", error);
		await feedback(error instanceof BackendAPIError ? error.message : "领取结果暂未确认，请返回新人返利核对。");
		return;
	}
	await message.send(FormatGui({
		header: [{
			label: "返回权益",
			command: "/我的权益"
		}],
		isPrivate,
		bid,
		title: "新人返利",
		content: Format.createMarkdown().addBlockquote(createQuoteMarkdown(data.flatMap((row) => [`第${row.dayIndex}天 · 已领取`, `获得：${row.rewardText}`]))),
		footer: [{
			label: "新人返利",
			command: "/新人返利"
		}]
	}));
});

//#endregion
export { res_default as default };