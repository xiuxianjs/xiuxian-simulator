import { parseRobotGuildMilestonesClaimAll } from "../../../api/bot/guild-claims-robot-query.js";
import { selects } from "../../config.js";
import { receiptPage, runRoutine } from "../routineView.js";
import { onResponse } from "alemonjs";

//#region src/response/guild/claimAllMilestones/res.ts
var res_default = onResponse(selects, async (e) => {
	const msg = e.MessageText?.trim() || "";
	const isDaily = /^[!！/#＃]?(?:领取全部|一键领取)宗门日活奖励$/.test(msg);
	const isWeekly = /^[!！/#＃]?(?:领取全部|一键领取)宗门周活奖励$/.test(msg);
	if (!isDaily && !isWeekly) return;
	await runRoutine(e, "guild.milestone-claim-all", { type: isDaily ? "daily_activity" : "weekly_activity" }, parseRobotGuildMilestonesClaimAll, isWeekly, (data) => {
		if (!data.claimed.length) return receiptPage(isWeekly, "结果待核对", ["请核对原回执和当前领取状态，避免重复提交。"]);
		const lines = ["已领取 " + data.claimed.length + " 档 · " + data.claimed.map((item) => "#" + item.id).join("、"), data.message];
		if (data.partial) lines.push("已列出的奖励已经领取，后续失败不代表整批回滚。请核对剩余奖励。系统不自动重新领取整批奖励。");
		return receiptPage(isWeekly, data.partial ? "部分领取" : "领取成功", lines);
	});
});

//#endregion
export { res_default as default };