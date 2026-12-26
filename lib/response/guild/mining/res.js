import { parseRobotGuildMining } from "../../../api/bot/guild-activity-robot-query.js";
import { selects } from "../../config.js";
import { receiptPage, runRoutine } from "../routineView.js";
import { onResponse } from "alemonjs";

//#region src/response/guild/mining/res.ts
const title = "宗门采矿";
var res_default = onResponse(selects, (e) => runRoutine(e, "guild.mining", {}, parseRobotGuildMining, false, ({ outcome, receipt, message }) => {
	const status = outcome === "started" ? "启动成功" : outcome === "in_progress" ? "尚未到结算时间" : "结算成功";
	const lines = [
		receipt.guildName + " #" + receipt.guildId,
		"结算条件：每满1小时可结算，最多累计6小时",
		message
	];
	if (outcome === "in_progress") lines.push("距下次结算：" + receipt.remainingSeconds + "秒。重复请求不会加快产出。");
	if (outcome === "settled" && receipt.dailyActivityAdded === 0) lines.push("本次日活：+0");
	return {
		...receiptPage(false, status, lines),
		title
	};
}, { title }));

//#endregion
export { res_default as default };