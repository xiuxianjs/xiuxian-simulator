import { parseRobotGuildWorship } from "../../../api/bot/guild-activity-robot-query.js";
import { selects } from "../../config.js";
import { receiptPage, runRoutine } from "../routineView.js";
import { onResponse } from "alemonjs";

//#region src/response/guild/worship/res.ts
const WORSHIP_REG = /^[!！/#＃]?祭祀祖师(?:\s+(灵石|灵晶|道晶))?$/;
const title = "祭祀祖师";
var res_default = onResponse(selects, (e) => {
	const offer = e.MessageText?.trim().match(WORSHIP_REG)?.[1] ?? "";
	return runRoutine(e, "guild.worship", { offer }, parseRobotGuildWorship, false, (result) => {
		if (result.code === "OK") {
			const data = result.data;
			const page = receiptPage(false, "祭祀成功 · 今日已完成", [
				data.offerText,
				data.dailyActivityText,
				data.contributionText,
				data.message
			]);
			page.footer[0].push({
				label: "宗门主线",
				command: "/宗门主线"
			});
			return {
				...page,
				title
			};
		}
		const data = result.data;
		const available = data.canWorship && !data.dailyWorshipDone;
		const status = data.dailyWorshipDone ? "今日已完成 · 次数已达上限" : available ? "今日可祭祀" : "暂不可祭祀";
		return {
			title,
			sections: [{ lines: [
				"状态：" + status,
				data.introText,
				data.noticeText
			] }, ...data.offers.map((item) => ({
				lines: [item.line],
				actions: available && item.canWorship ? [{
					label: "祭祀" + item.name,
					command: "/祭祀祖师 " + item.name
				}] : []
			}))],
			footer: [[{
				label: "返回宗门日常",
				command: "/宗门日常"
			}], ...!available ? [[{
				label: "返回宗门",
				command: "/我的宗门"
			}]] : []]
		};
	}, {
		title,
		readOnly: !offer
	});
});

//#endregion
export { res_default as default };