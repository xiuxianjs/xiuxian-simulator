import { parseTeamApplicationStatus } from "../../../api/bot/team-actions.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { teamWorkflowView } from "../workflowView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/team/joinTeam/res.ts
/**
* 加入队伍
* 指令：加入队伍 [队伍ID]
*/
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const match = (e.MessageText || "").trim().match(/^(!|！|\/|#|＃)?加入队伍(?:\s+([\s\S]*))?$/);
	if (!match) return;
	const input = String(match[2] ?? "").trim();
	const teamId = /^\d+$/.test(input) ? Number(input).toString() : input;
	const view = teamWorkflowView(e, "teams.apply", "申请入队");
	try {
		const result = await runRobotBusiness(e, "teams.apply", { teamId }, (value) => {
			const data = parseTeamApplicationStatus(value);
			if (data.teamId !== void 0 && String(data.teamId) !== teamId) throw new Error("队伍编号不一致");
			return data;
		}, next, view.render, void 0, view.handleError);
		if (result.handled) return;
		const data = result.data;
		await view.send([{
			lines: [
				data.autoApproved ? "状态：队长已开启好友自动审批，你已成功加入队伍。" : "状态：入队申请已发送，请等待队长审核。",
				...data.teamId ? [`队伍编号：${data.teamId}`] : [],
				...data.applicationId ? [`申请编号：${data.applicationId}`] : []
			],
			actions: !data.autoApproved && data.applicationId ? [{
				label: "取消申请",
				command: `/取消队伍申请 ${data.applicationId}`
			}] : []
		}]);
	} catch {
		await view.failure();
	}
});

//#endregion
export { res_default as default };