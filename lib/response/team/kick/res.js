import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseTeamTargetMutation } from "../../../api/bot/team-actions.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseTargetSuggestions } from "../../targetSuggestions.js";
import { resolveRobotTarget } from "../../../utils/targetUid.js";
import { memberCandidates, memberTargetLabel } from "../memberView.js";
import { teamWorkflowView } from "../workflowView.js";
import { onResponse, useEvent, useMention } from "alemonjs";

//#region src/response/team/kick/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const [mention] = useMention();
	const target = await resolveRobotTarget(e.MessageText ?? "", mention);
	const view = teamWorkflowView(e, "teams.kick", "踢出队员");
	try {
		const result = await runRobotBusiness(e, "teams.kick", {
			target,
			suggestTargets: true
		}, (value) => parseTargetSuggestions(value, (raw) => parseTeamTargetMutation(raw, false)), next, view.render, void 0, view.handleError);
		if (result.handled) return;
		if (result.data.mode === "suggestions") {
			await message.send(memberCandidates(e, "队伍踢出", result.data.ids, void 0, result.data.reason));
			return;
		}
		if (result.data.result.outcome === "target_missing") {
			await view.send([{ lines: [
				"状态：未找到有效的目标队员。",
				"说明：从当前队伍成员核对编号，或直接 @目标。",
				"权限：仅队长可踢出其他成员。"
			] }]);
			return;
		}
		if (!target) throw new Error("踢出队员回执不一致");
		await view.send([{ lines: [
			"状态：已将该玩家踢出队伍。",
			memberTargetLabel(target && "uid" in target ? target.uid : void 0, !!target && "bid" in target),
			"影响：目标成员已退出原队伍，其余成员继续留队。"
		] }]);
	} catch {
		await view.failure();
	}
});

//#endregion
export { res_default as default };