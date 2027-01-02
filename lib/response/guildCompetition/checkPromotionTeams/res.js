import { FormatGui } from "../../../utils/messageHelper.js";
import { section } from "../../presentation/sections.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseCompetitionPromotionTeams } from "../../../api/bot/competition-read-projections.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/guildCompetition/checkPromotionTeams/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const send = async (content) => {
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: "宗门大比 · 晋级赛队伍",
			content,
			footer: [[{
				label: "刷新队伍",
				command: "/查看晋级赛队伍"
			}], [{
				label: "返回大比",
				command: "/宗门大比"
			}]]
		}));
	};
	const sendFailure = async (text) => {
		const unavailable = text === "record not found";
		await send(Format.createMarkdown().addText(unavailable ? "赛程未开放" : "状态：加载失败").addNewline().addText(unavailable ? "本期暂无赛程安排。" : text));
	};
	const loaded = await runRobotBusiness(e, "competition.promotion-teams", {}, parseCompetitionPromotionTeams, next, async (reply) => {
		await sendFailure(reply.text);
	}).catch(async (error) => {
		await sendFailure(error instanceof Error ? error.message : "查询晋级赛队伍失败");
		return { handled: true };
	});
	if (loaded.handled) return;
	const { teams, open, phaseName } = loaded.data;
	const md = Format.createMarkdown();
	if (phaseName) md.addText("当前阶段：" + phaseName).addNewline();
	if (open === false) md.addText("晋级赛尚未开放");
	else if (!teams.length) md.addText("暂无晋级赛队伍");
	else {
		md.addText(`晋级队伍：${teams.length}支`).addNewline();
		for (const team of teams) {
			const rank = team.rank > 0 ? `第${team.rank}名` : "排名待定";
			md.addBlockquote(section({
				title: team.guildName,
				id: team.guildId,
				lines: [`${rank} · 胜场${team.wins}`, "状态：" + (team.statusName ?? "已晋级")]
			}));
		}
	}
	await send(md);
});

//#endregion
export { res_default as default };