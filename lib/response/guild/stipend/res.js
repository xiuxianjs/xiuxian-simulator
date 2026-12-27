import { parseRobotGuildStipend } from "../../../api/bot/guild-claims-robot-query.js";
import { selects } from "../../config.js";
import { receiptPage, runRoutine } from "../routineView.js";
import { onResponse } from "alemonjs";

//#region src/response/guild/stipend/res.ts
var res_default = onResponse(selects, (e) => runRoutine(e, "guild.stipend-claim", {}, parseRobotGuildStipend, true, (data) => receiptPage(true, "领取成功", ["本周活跃度：" + data.receipt.weeklyActivity + "点", data.message])));

//#endregion
export { res_default as default };