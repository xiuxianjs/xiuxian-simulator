import { FormatGui } from "../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { MSG_TEAM } from "../../../constants/messages.js";
import { parseTeamTargetMutation } from "../../../api/bot/team-actions.js";
import { resolveRobotTarget } from "../../../utils/targetUid.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseTargetSuggestions, targetSuggestionsBubble } from "../../targetSuggestions.js";
import { backToTeam } from "../queryView.js";
import { teamWorkflowView } from "../workflowView.js";
import { Format, onResponse, useEvent, useMention } from "alemonjs";

//#region src/response/team/inviteTeam/res.ts
/**
* 邀请入队
* 指令：邀请入队 [目标玩家UID/@目标]
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const [mention] = useMention();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const messageText = e.MessageText || "";
	const targetUid = await resolveRobotTarget(messageText, mention);
	const view = teamWorkflowView(e, "teams.invite", "邀请入队");
	let data;
	try {
		const result = await runRobotBusiness(e, "teams.invite", {
			target: targetUid,
			suggestTargets: true
		}, (value) => parseTargetSuggestions(value, (raw) => parseTeamTargetMutation(raw, true)), next, view.render, void 0, view.handleError);
		if (result.handled) return;
		if (result.data.mode === "suggestions") {
			await message.send(targetSuggestionsBubble(e, "邀请入队", result.data.ids, result.data.reason));
			return;
		}
		data = result.data.result;
	} catch {
		await view.failure();
		return;
	}
	if (data.outcome === "target_missing") {
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: "邀请入队",
			content: Format.createMarkdown().addText("状态：未找到有效的目标玩家，请核对真实UID，或直接 @已注册道友。"),
			footer: [[{
				label: "查看好友",
				command: "/我的好友"
			}], [backToTeam]]
		}));
		return;
	}
	await view.send([{
		lines: [
			`状态：${data.autoAccepted ? MSG_TEAM.INVITE_AUTO_ACCEPTED : MSG_TEAM.INVITE_SENT}。`,
			...data.invitationId ? [`邀请编号：${data.invitationId}`] : [],
			...data.autoAccepted ? ["说明：可在我的队伍核对成员。"] : ["说明：等待受邀道友处理。", ...data.invitationId ? ["说明：取消邀请使用本次回执的邀请编号。"] : ["说明：本次回执未返回有效邀请编号。"]]
		],
		actions: data.invitationId ? [{
			label: "取消本次邀请",
			command: `/取消队伍邀请 ${data.invitationId}`
		}] : []
	}]);
});

//#endregion
export { res_default as default };