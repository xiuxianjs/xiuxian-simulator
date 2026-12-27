import { commandCharacterLength } from "../../../utils/commandPrefix.js";
import { BUBBLE_LIMITS } from "../../presentation/tokens.js";
import { buildBubble } from "../../presentation/bubble.js";
import { formatNumber } from "../../../utils/formatHelper.js";
import { formatGameTime } from "../../../utils/gameTime.js";
import { exactInteger } from "../../../api/core/exact-json.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseBackendTeamBattleDetail } from "../../../api/bot/queries.js";
import { selects } from "../../config.js";
import { detailOrigin } from "../../detailOrigin.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { battleMemoryUrl } from "../../../utils/battleMemoryMessage.js";
import { battleQueryView, battleSummary } from "../battleView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/team/battleDetail/res.ts
function memberRewards(reward) {
	if (!reward) return ["结算：暂无个人奖励记录。"];
	try {
		const lines = [
			[
				"expGained",
				"修为",
				"+"
			],
			[
				"spiritStoneGained",
				"灵石",
				"+"
			],
			[
				"spiritCostPaid",
				"精力消耗",
				""
			]
		].flatMap(([key, label, prefix]) => {
			const value = reward[key];
			return value === void 0 || value === null ? [] : [`${label}：${prefix}${formatNumber(exactInteger(value))}`];
		});
		return lines.length ? lines : ["结算：暂无可展示的个人奖励数值。"];
	} catch {
		return ["结算：奖励数据待核对。"];
	}
}
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const origin = detailOrigin(e.MessageText ?? "");
	const match = origin.input.match(/^(!|！|\/|#|＃)?队伍战斗详情\s+(\d+)$/);
	const recordId = Number(match?.[2] ?? 0);
	const retry = Number.isSafeInteger(recordId) && recordId > 0 ? `/队伍战斗详情 ${recordId}${origin.suffix}` : "/队伍战斗记录";
	const view = battleQueryView(e, "teams.battle-detail", retry, origin.back("/队伍战斗记录"));
	try {
		const loaded = await runRobotBusiness(e, "teams.battle-detail", { recordId: recordId.toString() }, (value) => {
			if (value && typeof value === "object") {
				if ("found" in value && value.found === false) return { found: false };
				if ("error" in value && typeof value.error === "string") return { error: value.error };
			}
			return {
				detail: parseBackendTeamBattleDetail(value, recordId),
				startedAt: value && typeof value === "object" && "startedAt" in value && typeof value.startedAt === "string" ? formatGameTime(value.startedAt) : void 0
			};
		}, next, view.render, void 0, view.handleError);
		if (loaded.handled) return;
		const result = loaded.data;
		if ("found" in result) {
			await view.renderReason("记录不存在");
			return;
		}
		if ("error" in result) {
			if (result.error === "你无权查看该队伍战斗记录" || result.error === "无权查看该队伍战斗记录") await view.renderReason(result.error);
			else await view.failure();
			return;
		}
		const { detail, startedAt } = result;
		const summary = battleSummary(detail);
		if (startedAt) summary.lines.push(`开始时间：${startedAt}`);
		const memberSections = detail.members.map((member) => ({
			title: member.userName || "未知",
			id: member.userId,
			suffix: member.isLeader ? "· 当时队长" : "· 参战队员",
			lines: [`出战位置：${member.position} 号位`, ...memberRewards(member.rewardSnapshot)]
		}));
		const logId = detail.battleLogId;
		const command = logId ? `/查看战斗过程 ${logId}` : void 0;
		const safeLogId = logId && [...logId].every((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127);
		const hasText = command && safeLogId && commandCharacterLength(command) <= BUBBLE_LIMITS.commandCharacters;
		await message.send(buildBubble({
			...view.frame,
			sections: [
				summary,
				...memberSections.length ? memberSections : [{ lines: ["状态：暂无参战成员明细。"] }],
				{
					lines: [!logId ? "战报：暂无可查看的战斗日志。" : hasText ? "战报：可查看文字记录或战斗回忆。" : "战报：可通过战斗回忆查看。"],
					actions: hasText ? [{
						label: "查看战报（文字）",
						command
					}] : []
				}
			],
			footer: [view.backs],
			keyboard: logId ? [[{
				label: "战斗回忆",
				command: battleMemoryUrl(logId),
				type: "link"
			}]] : void 0
		}));
	} catch {
		await view.failure();
	}
});

//#endregion
export { res_default as default };