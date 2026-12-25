import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { MSG_TEAM } from "../../../constants/messages.js";
import { parseBackendTeamWorkflow } from "../../../api/bot/social-workflows.js";
import { resolveTransferTarget } from "../../../utils/teamTarget.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseTargetSuggestions } from "../../targetSuggestions.js";
import { memberCandidates, memberTargetLabel } from "../memberView.js";
import { teamWorkflowView } from "../workflowView.js";
import { onResponse, useEvent, useMention } from "alemonjs";

//#region src/response/team/transferLeader/res.ts
const reasons = {
	self: "不能转让给自己",
	not_in_team: "你还未加入队伍",
	not_leader: "你不是队长",
	target_not_in_team: "目标成员不在队伍中"
};
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const [mention] = useMention();
	const target = await resolveTransferTarget(e.UserId, e.MessageText ?? "", mention);
	const view = teamWorkflowView(e, "teams.leadership", "转让队长");
	try {
		const result = await runRobotBusiness(e, "teams.leadership", {
			...target ?? {},
			suggestTargets: true
		}, (value) => parseTargetSuggestions(value, (raw) => parseBackendTeamWorkflow(raw, "leadership")), next, view.render, void 0, view.handleError);
		if (result.handled) return;
		if (result.data.mode === "suggestions") {
			await message.send(memberCandidates(e, "转让队长", result.data.ids, void 0, result.data.reason));
			return;
		}
		const data = result.data.result;
		if (!("outcome" in data)) throw new Error("队伍操作响应不完整");
		if (data.outcome === "target_missing") {
			await view.send([{ lines: [
				"状态：未找到有效的目标队员。",
				"说明：从当前队伍成员核对编号，或直接 @目标。",
				"权限：仅队长可转让给其他成员。"
			] }]);
			return;
		}
		if (data.outcome !== "transferred") {
			if (data.outcome in reasons) {
				await view.render({
					title: "",
					heading: "",
					text: reasons[data.outcome],
					buttons: [],
					advice: []
				});
				return;
			}
			throw new Error("队伍操作响应不完整");
		}
		if (!target) throw new Error("队长转让回执不一致");
		await view.send([{ lines: [
			`状态：${MSG_TEAM.TRANSFER_SUCCESS}。`,
			memberTargetLabel(target?.targetUid, !!target?.targetBid),
			"影响：目标接任队长，你成为普通队员并继续留队。",
			"权限：后续队伍管理由新队长负责。"
		] }]);
	} catch {
		await view.failure();
	}
});

//#endregion
export { res_default as default };