import { internalCommandText } from "../../utils/commandPrefix.js";
import { sendMiddlewareReply } from "../middlewareReply.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { companionActivityView } from "../companion/activityView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/vitality/res.ts
const modes = {
	"": "home",
	调息: "regulate",
	勾栏: "visit",
	听曲: "listen",
	双修: "dual",
	记录: "history"
};
const back = {
	label: "返回怡红院",
	command: "/怡红院"
};
const record = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
function parseReply(value) {
	if (!record(value) || typeof value.title !== "string" || typeof value.heading !== "string" || typeof value.text !== "string" || !Array.isArray(value.advice) || value.advice.length !== 0 || !Array.isArray(value.buttons) || !value.buttons.every((button) => record(button) && typeof button.label === "string" && typeof button.command === "string" && [...button.command].length <= 80) || value.blocks !== void 0 && (!Array.isArray(value.blocks) || !value.blocks.every((block) => record(block) && typeof block.text === "string" && block.quoted === true))) throw new Error("怡红院响应不完整");
	return value;
}
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const command = internalCommandText(e.MessageText ?? "").trim();
	const match = /^\/?怡红院(?:\s+(.*))?$/u.exec(command);
	if (!match) {
		next();
		return;
	}
	const tail = (match[1] ?? "").trim();
	const confirmation = /^(确认|残谱)\s+(r1_[a-z0-9]+_cv_[a-z0-9]+_[0-9a-f]{24})$/u.exec(tail);
	const args = confirmation ? {
		mode: confirmation[1] === "确认" ? "confirm" : "verse",
		reference: confirmation[2]
	} : { mode: Object.hasOwn(modes, tail) ? modes[tail] : void 0 };
	if (!args.mode) {
		await sendMiddlewareReply(e, {
			title: "怡红院",
			heading: "",
			text: "请选择调息、勾栏或听曲。",
			buttons: [back],
			advice: []
		});
		return;
	}
	await showVitality(e, args, next);
});
async function showVitality(e, args, next, dual = false) {
	if (!dual) {
		const result = await runRobotBusiness(e, "vitality.command", args, parseReply, next);
		if (!result.handled) await sendMiddlewareReply(e, result.data, "footer");
		return;
	}
	const view = companionActivityView(e, "道侣 · 双修", true);
	try {
		const result = await runRobotBusiness(e, "vitality.command", args, parseReply, next, view.render, void 0, view.handleError);
		if (!result.handled) await view.renderDual(result.data);
	} catch {
		await view.pending();
	}
}

//#endregion
export { res_default as default, showVitality };