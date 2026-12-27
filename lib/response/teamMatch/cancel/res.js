import { parseBackendTeamMatchCancel } from "../../../api/bot/team-match-cancel.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { matchView } from "../view.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/teamMatch/cancel/res.ts
var res_default = onResponse(selects, async (e) => {
	if (!/^[!！/#＃]?取消匹配$/.test(e.MessageText ?? "")) return;
	const [, next] = useEvent();
	const view = matchView(e, "team-match.cancel");
	try {
		const loaded = await runRobotBusiness(e, "team-match.cancel", {}, parseBackendTeamMatchCancel, next, view.render, void 0, view.handleError);
		if (loaded.handled) return;
		const data = loaded.data;
		if (!data.cancelled) {
			await view.reason("本次未取消有效匹配记录", "结果待核对");
			return;
		}
		await view.send([{ lines: [
			"状态：取消成功。",
			`已取消匹配：${data.targetLabel}`,
			"影响：本次取消等待中的匹配，不会解散已经形成的队伍。",
			"说明：可查看队伍确认当前成员状态。"
		] }]);
	} catch {
		await view.failure();
	}
});

//#endregion
export { res_default as default };