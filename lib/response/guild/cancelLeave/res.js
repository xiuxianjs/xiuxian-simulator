import { parseGuildLeaveCancel } from "../../../api/bot/guild-leave-confirmation-cancel.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { guildMemberView } from "../memberView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/guild/cancelLeave/res.ts
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const cmd = (e.MessageText ?? "").trim().replace(/^[!！/#＃]/, "");
	const action = cmd === "取消解散宗门" ? "dissolve" : cmd === "取消宗主转让" ? "transfer" : "";
	if (!action && cmd !== "取消退出宗门") return;
	const label = action === "dissolve" ? "解散宗门" : action === "transfer" ? "宗主转让" : "退出宗门";
	const view = guildMemberView(e, "guild.leave-cancel", "取消" + label, true, []);
	try {
		const loaded = await runRobotBusiness(e, "guild.leave-cancel", action ? { action } : {}, parseGuildLeaveCancel, next, view.render, void 0, view.handleError);
		if (loaded.handled) return;
		await view.send([{ lines: [loaded.data.deleted ? "状态：已取消" + label + "操作。" : action ? "状态：暂无待确认的" + label + "操作。" : "状态：暂无待确认的退出操作。", "说明：可返回宗门核对成员身份。"] }]);
	} catch {
		await view.pending();
	}
});

//#endregion
export { res_default as default };