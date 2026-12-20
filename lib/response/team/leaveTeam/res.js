import { parseTeamAcknowledgement } from "../../../api/bot/team-actions.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { teamWorkflowView } from "../workflowView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/team/leaveTeam/res.ts
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	if (!/^[!！/#＃]?离开队伍$/.test(e.MessageText ?? "")) return;
	const view = teamWorkflowView(e, "teams.leave", "离开队伍");
	try {
		if ((await runRobotBusiness(e, "teams.leave", {}, (value) => parseTeamAcknowledgement(value, "left"), next, view.render, void 0, view.handleError)).handled) return;
		await view.send([{ lines: [
			"状态：你已离开队伍。",
			"影响：本人的原队伍成员身份已解除。",
			"成员去向：其余成员仍留在原队伍；有效队伍的队长离开时，由仍在队中的有效成员按出战位置顺序继任。",
			"说明：若原队伍已无有效成员，队伍将不再对外可用。"
		] }]);
	} catch {
		await view.failure();
	}
});

//#endregion
export { res_default as default };