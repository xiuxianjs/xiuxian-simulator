import { parseRobotGuildCheckin } from "../../../api/bot/guild-daily-robot-query.js";
import { selects } from "../../config.js";
import { receiptPage, runRoutine } from "../routineView.js";
import { onResponse } from "alemonjs";

//#region src/response/guild/checkin/res.ts
var res_default = onResponse(selects, (e) => runRoutine(e, "guild.checkin", {}, parseRobotGuildCheckin, false, ({ data }) => ({
	...receiptPage(false, "签到成功 · 今日已完成", ["本周累计签到：" + data.receipt.weeklyCheckinCount + "次", data.message]),
	title: "宗门签到"
}), { title: "宗门签到" }));

//#endregion
export { res_default as default };