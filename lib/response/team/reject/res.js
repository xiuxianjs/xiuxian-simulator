import { parseTeamAcknowledgement } from "../../../api/bot/team-actions.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { teamWorkflowView } from "../workflowView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/team/reject/res.ts
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const match = (e.MessageText ?? "").match(/^[!！/#＃]?队伍拒绝\s+(\d+)$/);
	if (!match) return;
	const id = Number(match[1]).toString();
	const view = teamWorkflowView(e, "teams.application-reject", "拒绝入队申请");
	try {
		if ((await runRobotBusiness(e, "teams.application-reject", { applicationId: id }, (value) => parseTeamAcknowledgement(value, "rejected"), next, view.render, void 0, view.handleError)).handled) return;
		await view.send([{ lines: [
			"状态：已拒绝该玩家的入队申请。",
			`申请编号：${id}`,
			"说明：本次申请已结束。"
		] }]);
	} catch {
		await view.failure();
	}
});

//#endregion
export { res_default as default };