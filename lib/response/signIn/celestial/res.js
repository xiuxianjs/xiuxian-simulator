import { FormatGui, createQuoteMarkdown } from "../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseRobotCelestialCheckIn } from "../../../api/bot/signin-robot-query.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/signIn/celestial/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const render = async (status, lines) => {
		const content = Format.createMarkdown().addText(`状态：${status}`).addNewline();
		content.addBlockquote(createQuoteMarkdown(lines.filter(Boolean)));
		await message.send(FormatGui({
			isPrivate: e.isPrivate ?? false,
			bid: e.UserId,
			title: "登仙台签到",
			content,
			footer: [[{
				label: "查看时段",
				command: "/签到日历 时段"
			}, {
				label: "今日待办",
				command: "/任务面板 待办"
			}], [{
				label: "返回签到概览",
				command: "/签到概览"
			}]]
		}));
	};
	const feedback = async (text) => {
		const [first, ...details] = text.split("\n");
		if (first.startsWith("当前时段已签到") || first.startsWith("今日已签到")) await render("已签到", [
			first,
			"本次未重复发奖",
			...details
		]);
		else if (first === "当前不在签到时段" || first === "当前没有可签到的登仙台时段" || first === "暂无登仙台时段配置") await render(first, ["可查看各时段开放时间和今日签到记录。", ...details]);
		else await render("结果待核对", ["请查看时段核对今日签到记录，避免重复提交。", ...details]);
	};
	try {
		const loaded = await runRobotBusiness(e, "checkin.celestial", {}, parseRobotCelestialCheckIn, next, (reply) => feedback(reply.text));
		if (loaded.handled) return;
		const { message: receipt, ritualText } = loaded.data.data;
		const [, ...lines] = receipt.split("\n");
		await render("签到成功", [...lines.map((line) => line.replace(/^🎁 /u, "")), ritualText]);
	} catch {
		await feedback("");
	}
});

//#endregion
export { res_default as default };