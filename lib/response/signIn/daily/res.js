import { FormatGui, createQuoteMarkdown } from "../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseRobotDailyCheckIn } from "../../../api/bot/signin-robot-query.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/signIn/daily/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const frame = {
		isPrivate: e.isPrivate ?? false,
		bid: e.UserId,
		title: "日常签到",
		footer: [
			{
				label: "查看签到日历",
				command: "/签到日历 日常",
				autoEnter: false
			},
			{
				label: "返回签到概览",
				command: "/签到概览",
				autoEnter: false
			},
			{
				label: "今日待办",
				command: "/任务面板 待办",
				autoEnter: false
			}
		]
	};
	const render = async (status, lines, ritual = "") => {
		const content = Format.createMarkdown().addText("状态：" + status).addNewline();
		if (lines.length) content.addBlockquote(createQuoteMarkdown(lines.map((line) => line.replace(/^🎁 /u, ""))));
		if (ritual) content.addNewline().addText(ritual);
		await message.send(FormatGui({
			...frame,
			content
		}));
	};
	const feedback = async (reason) => {
		const [first, ...details] = reason.split("\n");
		if (first.includes("今日已签到")) {
			await render("今日已签到", details.filter(Boolean));
			return;
		}
		const unknown = /签到失败|暂时不可用|超时|响应不完整|暂未确认|待核对|内部错误/.test(first);
		await render(unknown ? "结果待核对" : "暂不可签到", [...unknown ? [] : [first], ...unknown ? ["请查看签到日历核对今日状态，避免重复提交。"] : details.filter(Boolean)]);
	};
	try {
		const loaded = await runRobotBusiness(e, "checkin.daily", {}, parseRobotDailyCheckIn, next, (reply) => feedback(reply.text));
		if (loaded.handled) return;
		const { message: receipt, ritualText } = loaded.data.data;
		const [, ...lines] = receipt.split("\n");
		await render("今日签到成功", lines.filter(Boolean), ritualText);
	} catch {
		await feedback("日常签到失败，结果暂未确认。");
	}
});

//#endregion
export { res_default as default };