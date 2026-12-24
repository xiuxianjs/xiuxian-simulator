import { errorBubble, resultBubble } from "../../presentation/presets.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/experienceOverflow/confirm/res.ts
function parseResult(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("修为溢出确认响应不完整");
	const data = value;
	if (typeof data.operation !== "string" || typeof data.title !== "string" || !Array.isArray(data.lines) || !data.lines.every((line) => typeof line === "string")) throw new Error("修为溢出确认响应不完整");
	const actions = Array.isArray(data.actions) ? data.actions.flatMap((action) => {
		if (!action || typeof action !== "object" || Array.isArray(action)) return [];
		const { label, command } = action;
		return typeof label === "string" && typeof command === "string" ? [{
			label,
			command
		}] : [];
	}) : [];
	return {
		operation: data.operation,
		title: data.title,
		lines: data.lines,
		...actions.length ? { actions } : {},
		...typeof data.backLabel === "string" ? { backLabel: data.backLabel } : {},
		...typeof data.backCommand === "string" ? { backCommand: data.backCommand } : {}
	};
}
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, parentNext] = useEvent();
	const match = (e.MessageText || "").trim().replace(/^[/#＃!！]+\s*/, "").match(/^确认修为溢出\s+(r1_[^\s]+)(?:\s+(安全))?\s*$/);
	if (!match) {
		await message.send(errorBubble({
			isPrivate,
			bid,
			title: "修为溢出确认 · 无法确认",
			reason: "状态：确认指令不完整。请从修为溢出提醒气泡中重新选择。",
			actions: [],
			footer: [{
				label: "返回",
				command: "/我"
			}]
		}));
		return;
	}
	try {
		const response = await runRobotBusiness(e, "experience.overflow-confirm", {
			reference: match[1],
			safe: Boolean(match[2])
		}, parseResult, parentNext);
		if (response.handled) return;
		const data = response.data;
		await message.send(resultBubble({
			isPrivate,
			bid,
			title: data.title,
			status: "done",
			lines: data.lines,
			...data.actions?.length ? { actions: data.actions } : {},
			footer: [{
				label: data.backLabel ?? "返回",
				command: data.backCommand ?? "/我"
			}]
		}));
	} catch {
		await message.send(errorBubble({
			isPrivate,
			bid,
			title: "修为溢出确认 · 结果待核对",
			reason: "状态：暂未确认本次操作结果。请返回原玩法页面核对，不要重复点击确认。",
			actions: [],
			footer: [{
				label: "返回",
				command: "/我"
			}]
		}));
	}
});

//#endregion
export { res_default as default };