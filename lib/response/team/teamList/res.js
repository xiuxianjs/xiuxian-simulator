import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseBackendTeams } from "../../../api/bot/queries.js";
import { PAGE_SIZE } from "../../../constants/common.js";
import "../../../constants/index.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { backToTeam, myApplications, myInvitations, teamQueryView } from "../queryView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/team/teamList/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const match = (e.MessageText ?? "").match(/^(!|！|\/|#|＃)?队伍列表(?:\s+(\d+))?$/);
	const page = match?.[2] ? Number(match[2]) : 1;
	const view = teamQueryView(e, "teams.list", "队伍列表", `/队伍列表 ${Number.isSafeInteger(page) && page > 0 ? page : 1}`);
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "teams.list", {
			page,
			pageSize: 5
		}, parseBackendTeams, next, view.render, void 0, view.handleError);
	} catch {
		await view.failure();
		return;
	}
	if (loaded.handled) return;
	const result = loaded.data;
	if (!result.teams.length) {
		await view.renderReason(result.total > 0 ? "本页暂无队伍" : "暂无队伍");
		return;
	}
	await message.send(buildBubble({
		...view.frame,
		sections: result.teams.map((team) => ({
			title: `${team.leaderName}的队伍`,
			id: team.teamId,
			lines: [
				`状态：${team.atCapacity === true ? "人数已满" : "可查看入队条件"}`,
				...team.leaderId && team.leaderId > 0 ? [`队长编号：${team.leaderId}`] : [],
				`人数：${team.memberCount}/${team.maxMembers}`,
				`境界门槛：${team.minRealmName ?? "无"}`
			],
			actions: [{
				label: "查看详情",
				command: `/队伍信息 ${team.teamId}`
			}, ...team.atCapacity === true ? [] : [{
				label: "申请入队",
				command: `/加入队伍 ${team.teamId}`
			}]]
		})),
		nav: result.currentPage >= 1 && result.currentPage <= result.totalPages ? {
			current: result.currentPage,
			total: result.totalPages,
			count: result.total,
			command: "/队伍列表 {page}"
		} : void 0,
		footer: [[myApplications, myInvitations], [backToTeam]]
	}));
});

//#endregion
export { res_default as default };