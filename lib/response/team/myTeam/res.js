import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseBackendTeamInfo } from "../../../api/bot/team-info-queries.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { sendSecondLayerLockedPage } from "../../access/secondLayer.js";
import { backToSocial, myApplications, myInvitations, teamPage, teamQueryView } from "../queryView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/team/myTeam/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	if (!/^(!|！|\/|#|＃)?(我的队伍|查看队伍)$/.test(e.MessageText ?? "")) return;
	const view = teamQueryView(e, "teams.overview", "我的队伍", "/我的队伍");
	const { frame } = view;
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "teams.overview", {}, parseBackendTeamInfo, next, view.render, void 0, view.handleError);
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
	if (!team) {
		await message.send(buildBubble({
			...frame,
			sections: [{
				lines: ["状态：你还没有加入任何队伍。", "说明：创建后你将成为队长，也可查看队伍列表后申请入队。"],
				actions: [{
					label: "创建队伍",
					command: "/创建队伍"
				}, {
					label: "队伍列表",
					command: "/队伍列表"
				}]
			}],
			footer: [[
				myApplications,
				myInvitations,
				{
					label: "战斗记录",
					command: "/队伍战斗记录"
				}
			], [backToSocial]]
		}));
		return;
	}
	await message.send(teamPage(frame, team, true));
});

//#endregion
export { res_default as default };