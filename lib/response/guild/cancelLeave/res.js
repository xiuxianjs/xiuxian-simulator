import { parseGuildLeaveCancel } from "../../../api/bot/guild-leave-confirmation-cancel.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { guildMemberView } from "../memberView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/guild/cancelLeave/res.ts
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const view = guildMemberView(e, "guild.leave-cancel", "取消退出宗门", true, []);
	try {
		const loaded = await runRobotBusiness(e, "guild.leave-cancel", {}, parseGuildLeaveCancel, next, view.render, void 0, view.handleError);
		if (loaded.handled) return;
		await view.send([{ lines: [loaded.data.deleted ? "状态：已取消退出宗门操作。" : "状态：暂无待确认的退出操作。", "说明：可返回宗门核对成员身份。"] }]);
	} catch {
		await view.pending();
	}
});

//#endregion
export { res_default as default };