import { requestBackend, writeContext } from "./client.js";

//#region src/api/bot/team-invitation-inbox.ts
async function refreshBackendTeamInvitations(bid, uid, request) {
	if (!bid) throw new Error("操作缺少平台身份");
	const context = writeContext(request);
	return parseBackendTeamInvitationInbox(await requestBackend(bid, "post_players_id_team_invitations_refresh", {
		path: { id: uid },
		...context
	}));
}
function parseBackendTeamInvitationInbox(value) {
	const data = value;
	const nullableText = (value) => value === null || typeof value === "string";
	if (!data?.access || typeof data.access.ok !== "boolean" || !nullableText(data.access.realmName) || !Array.isArray(data.invitations) || data.invitations.some((row) => !row || !Number.isSafeInteger(row.id) || row.id <= 0 || !Number.isSafeInteger(row.teamId) || row.teamId <= 0 || !nullableText(row.leaderName) || !nullableText(row.inviterName) || !nullableText(row.createdAt) || row.createdAt !== null && !Number.isFinite(new Date(row.createdAt).getTime()))) throw new Error("队伍邀请接口返回不完整");
	return data;
}
function parseTeamInvitationPage(value, requested) {
	if (!value || typeof value !== "object" || !("total" in value)) return {
		...parseBackendTeamInvitationInbox(value),
		total: void 0
	};
	const { total } = value;
	if (typeof total !== "number" || !Number.isSafeInteger(total) || total < 0 || "access" in value) throw new Error("队伍邀请页总数无效");
	const data = parseBackendTeamInvitationInbox({
		...value,
		access: {
			ok: true,
			realmName: null
		}
	});
	const current = Math.min(requested, Math.max(1, Math.ceil(total / 2)));
	if (data.invitations.length !== Math.min(2, total - (current - 1) * 2)) throw new Error("队伍邀请分页不完整");
	return {
		...data,
		total
	};
}

//#endregion
export { parseBackendTeamInvitationInbox, parseTeamInvitationPage, refreshBackendTeamInvitations };