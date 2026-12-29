import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseTeamApplicationPage } from "../../../api/bot/team-application-page.js";
import { backToTeam } from "../queryView.js";
import { applicationSections, teamWorkflowView, workflowList } from "../workflowView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/team/applications/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const match = (e.MessageText ?? "").match(/^[!！/#＃]?(?:处理)?队伍申请(?:\s+(\d+))?$/);
	if (!match) return;
	const requested = Number(match[1] ?? 1);
	const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
	const view = teamWorkflowView(e, "teams.applications", "队伍申请", `/队伍申请 ${page}`);
	try {
		const loaded = await runRobotBusiness(e, "teams.applications", {
			pageOnly: true,
			page
		}, (value) => {
			if (value && typeof value === "object" && "error" in value && typeof value.error === "string") return { error: value.error };
			return parseTeamApplicationPage(value, page);
		}, next, view.render, void 0, view.handleError);
		if (loaded.handled) return;
		if ("error" in loaded.data) {
			await view.render({
				title: "",
				heading: "",
				text: loaded.data.error ?? "",
				buttons: [],
				advice: []
			});
			return;
		}
		const { applications, leaderName, teamId } = loaded.data;
		const count = loaded.data.total ?? applications.length;
		await message.send(workflowList(view.frame, applicationSections(applications), {
			title: `${leaderName}的队伍`,
			id: teamId,
			lines: [count ? `状态：${count} 条待处理入队申请。` : "状态：暂无入队申请。", "说明：同意后申请人加入队伍，拒绝后结束本次申请。"]
		}, page, "/队伍申请", [[backToTeam]], loaded.data.total));
	} catch {
		await view.failure();
	}
});

//#endregion
export { res_default as default };