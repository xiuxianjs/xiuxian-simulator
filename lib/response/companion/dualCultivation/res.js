import { internalCommandText } from "../../../utils/commandPrefix.js";
import { FormatGui } from "../../../utils/messageHelper.js";
import { section } from "../../presentation/sections.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { compactTreasureEffects } from "../../treasureEffects.js";
import { sendMiddlewareReply } from "../../middlewareReply.js";
import { parseBackendCompanionDualCultivation } from "../../../api/bot/companion-relationship-actions.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { settledExperienceEffectLines } from "../../dungeon/experienceBonus.js";
import { backToCompanion } from "../queryView.js";
import { companionActivityView, companionTasks } from "../activityView.js";
import { showVitality } from "../../vitality/res.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/companion/dualCultivation/res.ts
/**
* 双修指令
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const command = internalCommandText(e.MessageText ?? "").trim();
	const confirm = /^\/?双修\s+确认\s+(r1_[a-z0-9]+_cv_[a-z0-9]+_[0-9a-f]{24})$/u.exec(command);
	if (confirm) {
		await showVitality(e, {
			mode: "confirm",
			reference: confirm[1]
		}, next, true);
		return;
	}
	const direct = /^\/?双修\s+(60|120|240)$/u.exec(command);
	if (direct) {
		await showVitality(e, {
			mode: "dual",
			cost: Number(direct[1])
		}, next, true);
		return;
	}
	if (/^\/?双修\s+记录$/u.test(command)) {
		await showVitality(e, { mode: "history" }, next, true);
		return;
	}
	if (!/^\/?双修$/u.test(command)) {
		await sendMiddlewareReply(e, {
			title: "道侣 · 双修",
			heading: "",
			text: "可用档位为 60、120 或 240 气血。",
			buttons: [{
				label: "返回道侣",
				command: "/我的道侣"
			}],
			advice: []
		}, "footer");
		return;
	}
	const view = companionActivityView(e, "道侣 · 双修", true);
	const render = adviceRenderer(async (reply) => {
		if (reply.blocks?.length && reply.buttons.some((button) => button.command.startsWith("/双修 确认 "))) await view.renderDual(reply);
		else await view.render(reply);
	});
	try {
		const response = await runRobotBusiness(e, "companion.dual-cultivation", {}, parseBackendCompanionDualCultivation, next, render, void 0, view.handleError);
		if (response.handled) return;
		const result = response.data;
		if (!result.success) {
			await view.pending();
			return;
		}
		const experience = result.experienceBreakdown?.totalExperience ?? result.creditedExperience;
		const lines = [
			"状态：双修成功 · 今日次数已使用",
			experience === void 0 ? "修为：已结算" : `修为：${experience}`,
			result.partnerCreditedExperience === void 0 ? "道侣修为：已结算" : `道侣修为：${result.partnerCreditedExperience}`,
			`同心值：+${result.tongxinGained}`
		];
		const md = Format.createMarkdown().addBlockquote(section({ lines }));
		const effects = [...settledExperienceEffectLines(result.experienceBonusText), ...compactTreasureEffects(result.treasureEffects)];
		if (effects.length) md.addNewline().addBlockquote(section({ lines: effects }));
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: "道侣 · 双修",
			content: md,
			footer: [[companionTasks], [backToCompanion]]
		}));
	} catch {
		await view.pending();
	}
});

//#endregion
export { res_default as default };