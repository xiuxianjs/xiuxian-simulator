import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseBackendTeamWorkflow } from "../../../api/bot/social-workflows.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { sendSecondLayerLockedPage } from "../../access/secondLayer.js";
import { backToTeam, backToTeamList, myInvitations } from "../queryView.js";
import { applicationSections, sentApplicationSections, teamWorkflowView, workflowList } from "../workflowView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/team/myApplications/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const match = (e.MessageText ?? "").match(/^[!！/#＃]?我的队伍申请(?:\s+(\d+))?$/);
	if (!match) return;
	const requested = Number(match[1] ?? 1);
	const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
	const view = teamWorkflowView(e, "teams.my-applications", "我的队伍申请", `/我的队伍申请 ${page}`);
	try {
		const loaded = await runRobotBusiness(e, "teams.my-applications", {}, (value) => {
			const data = parseBackendTeamWorkflow(value, "applications");
			if (!("records" in data)) throw new Error("队伍申请响应不完整");
			return data;
		}, next, view.render, void 0, view.handleError);
		if (loaded.handled) return;
		const { records, pending } = loaded.data;
		if (!records.canUseSecondLayerFeature) {
			sendSecondLayerLockedPage({
				...view.frame,
				message,
				realmName: records.realmName
			});
			return;
		}
		if (records.isLeader && pending) {
			await message.send(workflowList(view.frame, applicationSections(pending.applications), {
				title: `${pending.leaderName ?? "未知"}的队伍`,
				id: pending.teamId,
				lines: [pending.applications.length ? `状态：${pending.applications.length} 条待处理入队申请。` : "状态：暂无入队申请。", "说明：同意后申请人加入队伍，拒绝后结束本次申请。"]
			}, page, "/我的队伍申请", [[backToTeam]]));
			return;
		}
		await message.send(workflowList(view.frame, sentApplicationSections(records.applications), { lines: [records.applications.length ? `状态：已发出 ${records.applications.length} 条待审核申请。` : "状态：暂无待审核的队伍申请。", "说明：取消仅撤回待审核申请，已加入的队伍不受影响。"] }, page, "/我的队伍申请", [[myInvitations, backToTeamList], [backToTeam]]));
	} catch {
		await view.failure();
	}
});

//#endregion
export { res_default as default };