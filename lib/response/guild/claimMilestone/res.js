import { parseRobotGuildMilestoneClaim } from "../../../api/bot/guild-claims-robot-query.js";
import { selects } from "../../config.js";
import { receiptPage, runRoutine } from "../routineView.js";
import { onResponse } from "alemonjs";

//#region src/response/guild/claimMilestone/res.ts
var res_default = onResponse(selects, async (e) => {
	const msg = e.MessageText?.trim() || "";
	const args = { milestoneArg: (msg.match(/领取宗门日活奖励\s+(\d+)/) ?? msg.match(/领取宗门周活奖励\s+(\d+)/))?.[1] ?? "" };
	const weekly = msg.includes("周活");
	await runRoutine(e, "guild.milestone-claim", args, (value) => parseRobotGuildMilestoneClaim(value, Number(args.milestoneArg)), weekly, (data) => {
		if (!data.receipt) return receiptPage(weekly, "请指定奖励编号", [weekly ? data.message.replace("日活", "周活") : data.message]);
		const { receipt } = data;
		return receiptPage(receipt.type === "weekly_activity", "领取成功", [
			"奖励 #" + receipt.milestoneId,
			"活跃度：当前" + receipt.currentPoints + "点，领取需" + receipt.threshold + "点",
			data.message
		]);
	});
});

//#endregion
export { res_default as default };