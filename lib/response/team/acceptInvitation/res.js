import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseJoinedTeam } from "../../../api/bot/team-decision-result.js";
import { teamWorkflowView } from "../workflowView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/team/acceptInvitation/res.ts
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const match = (e.MessageText ?? "").match(/^[!！/#＃]?队伍邀请同意\s+(\d+)$/);
	if (!match) return;
	const id = Number(match[1]).toString();
	const view = teamWorkflowView(e, "teams.invitation-accept", "同意队伍邀请");
	try {
		const loaded = await runRobotBusiness(e, "teams.invitation-accept", { invitationId: id }, parseJoinedTeam, next, view.render, void 0, view.handleError);
		if (loaded.handled) return;
		await view.send([{ lines: [
			"状态：已接受邀请，加入队伍。",
			`邀请编号：${id}`,
			`队伍编号：${loaded.data}`
		] }]);
	} catch {
		await view.failure();
	}
});

//#endregion
export { res_default as default };