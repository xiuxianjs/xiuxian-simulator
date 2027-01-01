import { trackTeachingReceipt } from "../../../analytics/index.js";
import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { buildBubble } from "../../presentation/bubble.js";
import { createBackendRequestContext } from "../../../api/bot/context.js";
import { formatGameTime } from "../../../utils/gameTime.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { compactTreasureEffects } from "../../treasureEffects.js";
import { parseRobotBusinessEnvelope } from "../../../api/bot/robot-business.js";
import { parsePKReceipt } from "../../../api/bot/pk-receipt.js";
import { parseBackendRobbery } from "../../../api/bot/robbery.js";
import { buildBattleBubble } from "../../../utils/battleMemoryMessage.js";
import { resolveRobotTarget } from "../../../utils/targetUid.js";
import { selects } from "../../config.js";
import { finishRobotBusiness, runRobotBusiness } from "../../robotBusiness.js";
import { parseTargetSuggestions, targetSuggestionsBubble } from "../../targetSuggestions.js";
import { isExperienceEffectNote, settledExperienceEffectLines } from "../../dungeon/experienceBonus.js";
import { onResponse, useEvent, useMention } from "alemonjs";

//#region src/response/robbery/triple/res.ts
function parseTriple(value) {
	if (!value || typeof value !== "object" || !("first" in value) || !("next" in value) || !Array.isArray(value.next) || value.next.length > 2) throw new Error("三连打劫回执无效");
	return {
		first: parseBackendRobbery(value.first),
		next: value.next,
		unconfirmed: "unconfirmed" in value && value.unconfirmed === true
	};
}
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [mention] = useMention();
	const [, next] = useEvent();
	const isPrivate = isPrivateEvent(e);
	const receipts = [];
	let stopped = "";
	let stopButtons = [];
	const target = await resolveRobotTarget(e.MessageText, mention);
	const request = createBackendRequestContext(e);
	const feedback = (reply) => {
		stopped = reply.text;
		stopButtons = reply.buttons;
		return Promise.resolve();
	};
	if (!request.idempotencyKey) stopped = "消息缺少有效标识，无法安全发起三连打劫。";
	else try {
		const response = await runRobotBusiness(e, target ? "pvp.robbery.triple" : "pvp.robbery", {
			target,
			suggestTargets: true
		}, (value) => parseTargetSuggestions(value, parseTriple), next, feedback, request);
		if (response.handled) stopped ||= "本次未继续执行，请查看服务端提示。";
		else if (response.data.mode === "suggestions") {
			await message.send(targetSuggestionsBubble(e, "三连打劫", response.data.ids, response.data.reason));
			return;
		} else {
			const batch = response.data.result;
			receipts.push(batch.first);
			for (const raw of batch.next) {
				const round = parseRobotBusinessEnvelope(raw, e.UserId, parseBackendRobbery);
				if (round.middleware.identity.account.playerId !== e.uid) throw new Error("打劫回执身份不一致");
				trackTeachingReceipt(raw, e.uid);
				const result = await finishRobotBusiness(e, round, next, feedback, false, "pvp.robbery");
				if (result.handled) {
					stopped ||= "本次未继续执行，请查看服务端提示。";
					break;
				}
				receipts.push(result.data);
			}
			if (!stopped && receipts.length < 3) {
				if (batch.unconfirmed || receipts[receipts.length - 1].remaining !== 0) throw new Error("打劫回执不完整");
				stopped = "今日打劫次数已用完。";
			}
		}
	} catch {
		stopped = receipts.length ? `第${receipts.length + 1}次打劫结果暂未确认，请查看打劫记录。` : "本次三连打劫结果暂未确认，请查看打劫记录。";
	}
	const sections = [{
		plain: true,
		lines: [`已确认完成 ${receipts.length}/3 次`]
	}];
	for (const [index, result] of receipts.entries()) {
		const pk = parsePKReceipt(result);
		const won = pk?.won ?? result.winner === "A";
		const lines = [`第${index + 1}次 · ${result.targetName} · ${won ? "打劫成功" : "打劫失败"}`, `元力 -${result.qiCost} · 今日剩余${result.remaining}/${result.dailyMax}次`];
		if (won) {
			const loot = [];
			if (result.stoneReward) loot.push(`灵石+${result.stoneReward}`);
			if (result.crystalReward) loot.push(`灵晶+${result.crystalReward}`);
			lines.push(loot.length ? loot.join(" · ") : "未获得货币");
			lines.push(`煞气 +${result.shaQiChange}（当前${result.currentShaQi}）`);
			const otherBonusText = result.bonusText?.split(" · ").filter((note) => !isExperienceEffectNote(note)).join(" · ");
			if (otherBonusText) lines.push(otherBonusText);
			if (result.droppedItem) lines.push(`${pk ? "暂存" : "掉落"}：${result.droppedItem.name}×${result.droppedItem.quantity}${pk ? "（尚未到手）" : ""}`);
		}
		const experience = result.experience;
		if (result.normalExperienceGained !== void 0 || experience > 0) lines.push(`修为：${experience}`, ...settledExperienceEffectLines(result.bonusText));
		if (pk?.counterDeadline) lines.push(`对方反击截止：${formatGameTime(pk.counterDeadline)}`);
		if (result.losingStreakText) lines.push(result.losingStreakText);
		const buttons = pk && Number.isSafeInteger(result.logId) && result.logId > 0 ? [{
			label: "战报",
			command: `/争夺战报 ${result.logId}`
		}, {
			label: "文字记录",
			command: `/争夺回放 ${result.logId} 原战 1`
		}] : [{
			label: "文字记录",
			command: `/查看战斗过程 ${result.battleLogId}`
		}];
		sections.push({
			lines,
			actions: buttons
		});
		for (const line of compactTreasureEffects(result.treasureEffects)) sections.push({ lines: [line] });
	}
	const tailLines = [];
	if (receipts.length) {
		const last = receipts[receipts.length - 1];
		tailLines.push(`已确认消耗元力 ${receipts.reduce((sum, result) => sum + result.qiCost, 0)} · 今日剩余${last.remaining}/${last.dailyMax}次`);
	}
	if (stopped) tailLines.push(stopped);
	if (tailLines.length) sections.push({
		plain: true,
		lines: tailLines
	});
	const entries = receipts.map((result, index) => ({
		id: result.battleLogId,
		label: `战斗${index + 1}`
	}));
	const main = {
		isPrivate,
		bid: e.UserId,
		title: "三连打劫",
		sections,
		footer: [
			...stopButtons,
			{
				label: "打劫记录",
				command: "/打劫记录"
			},
			{
				label: "可打劫道友",
				command: "/可打劫道友"
			}
		]
	};
	if (entries.length <= 1) await message.send(buildBattleBubble(main, entries));
	else {
		await message.send(buildBubble(main));
		await message.send(buildBattleBubble({
			isPrivate,
			bid: e.UserId,
			title: "战斗回忆",
			bar: false,
			sections: []
		}, entries));
	}
});

//#endregion
export { res_default as default };