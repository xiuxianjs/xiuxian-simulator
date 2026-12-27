import { requireTeamObject } from "../../../api/bot/team-actions.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { teamWorkflowView } from "../workflowView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/team/cancelInvitation/res.ts
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const match = (e.MessageText ?? "").match(/^[!！/#＃]?取消队伍邀请\s+(\d+)$/);
	if (!match) return;
	const id = Number(match[1]).toString();
	const view = teamWorkflowView(e, "teams.invitation-cancel", "取消队伍邀请");
	try {
		if ((await runRobotBusiness(e, "teams.invitation-cancel", { invitationId: id }, (value) => {
			const data = requireTeamObject(value, "取消队伍邀请");
			if (data.outcome !== "cancelled") throw new Error("队伍邀请响应不完整");
			return data;
		}, next, view.render, void 0, view.handleError)).handled) return;
		await view.send([{ lines: [
			"状态：已取消邀请。",
			`邀请编号：${id}`,
			"说明：本次待处理邀请已撤回。"
		] }]);
	} catch {
		await view.failure();
	}
});

//#endregion
export { res_default as default };