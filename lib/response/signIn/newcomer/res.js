import { FormatGui, createQuoteMarkdown } from "../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseRobotNewcomerCheckIn } from "../../../api/bot/signin-robot-query.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/signIn/newcomer/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const render = async (status, lines, ritual = "") => {
		const content = Format.createMarkdown().addText(`状态：${status}`).addNewline();
		content.addBlockquote(createQuoteMarkdown([...lines, ritual].filter(Boolean)));
		await message.send(FormatGui({
			isPrivate: e.isPrivate ?? false,
			bid: e.UserId,
			title: "新人签到",
			content,
			footer: [[{
				label: "查看新人日历",
				command: "/签到日历 新人"
			}, {
				label: "今日待办",
				command: "/任务面板 待办"
			}], [{
				label: "返回签到概览",
				command: "/签到概览"
			}]]
		}));
	};
	const feedback = async (text, ritual = "") => {
		const [first, ...details] = text.split("\n");
		if (first.startsWith("今日已签到") || first === "今日已完成新人签到") await render("今日已签到", [
			"本次未重复发奖",
			...first.split(" · ").slice(1),
			...details
		], ritual);
		else if (first.startsWith("新人签到活动已于 ")) await render("活动已结束", [first.replace("新人签到活动已于 ", "截止日期：").replace(" 结束", ""), ...details], ritual);
		else await render("结果待核对", ["签到失败或回执未确认，请查看日历核对今日状态。", ...details], ritual);
	};
	try {
		const loaded = await runRobotBusiness(e, "checkin.newcomer", {}, parseRobotNewcomerCheckIn, next, (reply) => feedback(reply.text, reply.quote));
		if (loaded.handled) return;
		const { message: receipt, ritualText } = loaded.data.data;
		const [, ...lines] = receipt.split("\n");
		const details = lines.map((line) => line.replace(/^🎁 /u, ""));
		if (!details.some((line) => line.startsWith("签到奖励："))) details.splice(2, 0, "本次无签到奖励");
		await render("今日签到成功", [...details, "按累计天数发奖，无需连续签到。"], ritualText);
	} catch {
		await feedback("");
	}
});

//#endregion
export { res_default as default };