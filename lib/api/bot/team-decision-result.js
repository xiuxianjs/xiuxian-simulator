import { requireTeamObject } from "./team-actions.js";

//#region src/api/bot/team-decision-result.ts
/** The approve/accept operations return TeamView, including the resulting team ID. */
function parseJoinedTeam(value) {
	const data = requireTeamObject(value, "队伍处理");
	if (!Number.isSafeInteger(data.id) || Number(data.id) <= 0) throw new Error("队伍处理响应不完整");
	return Number(data.id);
}

//#endregion
export { parseJoinedTeam };