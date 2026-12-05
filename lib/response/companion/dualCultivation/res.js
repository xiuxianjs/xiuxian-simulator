import { internalCommandText } from "../../../utils/commandPrefix.js";
import { FormatGui } from "../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendTreasureEffects } from "../../treasureEffects.js";
import { sendMiddlewareReply } from "../../middlewareReply.js";
import { parseBackendCompanionDualCultivation } from "../../../api/bot/companion-relationship-actions.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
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
		}, next);
		return;
	}
	const direct = /^\/?双修\s+(60|120|240)$/u.exec(command);
	if (direct) {
		await showVitality(e, {
			mode: "dual",
			cost: Number(direct[1])
		}, next);
		return;
	}
	if (/^\/?双修\s+记录$/u.test(command)) {
		await showVitality(e, { mode: "history" }, next);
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
	const response = await runRobotBusiness(e, "companion.dual-cultivation", {}, parseBackendCompanionDualCultivation, next, async (reply) => {
		if (reply.blocks?.length) {
			await sendMiddlewareReply(e, reply, "footer");
			return;
		}
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: reply.title,
			content: Format.createMarkdown().addText(reply.text),
			footer: reply.buttons.length ? reply.buttons : void 0
		}));
	});
	if (response.handled) return;
	const result = response.data;
	const lines = [
		"灵息交融，双修已毕。",
		result.normalExperienceGained !== void 0 ? `你的修为 ${result.normalExperienceGained}` : result.creditedExperience === void 0 ? "你的修为已结算" : `你的修为 ${result.creditedExperience}`,
		result.partnerCreditedExperience === void 0 ? "道侣修为已结算" : `道侣修为 ${result.partnerCreditedExperience}`,
		`同心值 +${result.tongxinGained}`
	];
	const md = Format.createMarkdown();
	md.addText(lines.join("\n"));
	appendTreasureEffects(md, result.treasureEffects);
	message.send(FormatGui({
		isPrivate,
		bid,
		title: "",
		content: md,
		footer: [{
			label: "道侣任务",
			command: "/道侣任务"
		}, {
			label: "我的道侣",
			command: "/我的道侣"
		}]
	}));
});

//#endregion
export { res_default as default };