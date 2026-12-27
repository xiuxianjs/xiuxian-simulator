import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseBackendTeamInfo } from "../../../api/bot/team-info-queries.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { sendSecondLayerLockedPage } from "../../access/secondLayer.js";
import { teamPage, teamQueryView } from "../queryView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/team/teamInfo/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const match = (e.MessageText ?? "").match(/^(!|！|\/|#|＃)?队伍信息\s*(\d+)?$/);
	const teamId = match?.[2] ? Number(match[2]) : void 0;
	const view = teamQueryView(e, "teams.info", "队伍信息", teamId !== void 0 && Number.isSafeInteger(teamId) && teamId > 0 ? `/队伍信息 ${teamId}` : "/队伍信息");
	const { frame } = view;
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "teams.info", { teamId: teamId ? teamId.toString() : "" }, (value) => {
			const data = parseBackendTeamInfo(value);
			if (teamId && data.team && data.team.teamId !== teamId) throw new Error("队伍编号不一致");
			return data;
		}, next, view.render, void 0, view.handleError);
	} catch {
		await view.failure();
		return;
	}
	if (loaded.handled) return;
	const { access, team } = loaded.data;
	if (!access.ok) {
		sendSecondLayerLockedPage({
			bid: frame.bid,
			isPrivate: frame.isPrivate,
			message,
			title: frame.title,
			realmName: access.realmName
		});
		return;
	}
	if (!team?.exists) {
		await view.renderReason(!team && !teamId ? "你当前没有加入任何队伍" : "队伍不存在");
		return;
	}
	await message.send(teamPage(frame, team, false));
});

//#endregion
export { res_default as default };