import { SDKError } from "../../api/core/error.js";
import { buildBubble } from "../presentation/bubble.js";
import { createBackendRequestContext } from "../../api/bot/context.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { parseTrainingCommand, validRef } from "./commands.js";
import { quoteLines, receiptLines } from "./model.js";
import { advanceVerb, historyScreen, trainingScreen } from "./view.js";
import { logger, onResponse, useEvent } from "alemonjs";

//#region src/response/bodyTraining/res.ts
const back = {
	label: "返回身况",
	command: "/百脉淬身 身况",
	autoEnter: false
};
const myTraining = {
	label: "我的炼体",
	command: "/我的炼体",
	autoEnter: false
};
function record(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function view(value) {
	if (!record(value) || typeof value.unlocked !== "boolean" || value.unlocked && (!Number.isSafeInteger(value.stageId) || !record(value.attributes))) throw new Error("身况回执不完整");
	return value;
}
function quote(value) {
	if (!record(value) || typeof value.message !== "string" || typeof value.confirmationRef !== "string" || !validRef(value.confirmationRef)) throw new Error("确认凭据无效");
	return value;
}
function receipt(value) {
	if (!record(value) || typeof value.message !== "string" || typeof value.action !== "string") throw new Error("炼体回执不完整");
	return value;
}
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const send = (screen) => message.send(buildBubble({
		bid: e.UserId,
		isPrivate: e.isPrivate ?? e.name.startsWith("private."),
		...screen
	}));
	const notice = (message) => send({
		title: "百脉淬身",
		sections: [{ lines: [message] }],
		footer: [back]
	});
	const handleDailyLimit = async (error) => {
		if (!(error instanceof SDKError) || error.code !== "BODY_DAILY_LIMIT") return false;
		await send({
			title: "百脉淬身",
			sections: [{ lines: [`状态：${error.message}`] }],
			footer: [myTraining]
		});
		return true;
	};
	try {
		const cmd = parseTrainingCommand(e.MessageText ?? "");
		if (cmd.kind === "invalid") {
			await notice(cmd.message);
			return;
		}
		if (cmd.kind === "history") {
			const result = await runRobotBusiness(e, "bodyTraining.history", cmd.before ? { before: cmd.before } : {}, (value) => {
				if (!record(value) || !Array.isArray(value.entries) || !value.entries.every((entry) => record(entry) && Number.isSafeInteger(entry.id) && typeof entry.at === "string" && record(entry.receipt))) throw new Error("账本回执不完整");
				return value;
			}, next);
			if (!result.handled) await send(historyScreen(result.data, cmd.before, cmd.page, cmd.id));
			return;
		}
		if (cmd.kind === "view") {
			const prepare = cmd.pane === "开始" ? "start" : void 0;
			const result = await runRobotBusiness(e, "bodyTraining.overview", prepare ? { prepare } : {}, view, next);
			if (!result.handled) await send(trainingScreen(result.data, cmd.pane, cmd.page));
			return;
		}
		if (cmd.kind === "preview") {
			const result = await runRobotBusiness(e, "bodyTraining.preview", cmd.input, quote, next, void 0, void 0, handleDailyLimit);
			if (!result.handled) {
				const footer = cmd.input.action === "breakthrough" ? [myTraining, back] : [{
					label: "确认本次操作",
					command: "/百脉淬身 确认 " + result.data.confirmationRef,
					autoEnter: false
				}, back];
				await send({
					title: "百脉淬身 · 核对",
					sections: [{ lines: quoteLines(result.data, cmd.input.action) }],
					footer
				});
			}
			return;
		}
		const ctx = createBackendRequestContext(e, "bodyTraining.action");
		if (!ctx.idempotencyKey) {
			await notice("本次消息缺少回执编号，请重新发送指令。");
			return;
		}
		let params;
		if (cmd.kind === "advance") {
			const prepared = await runRobotBusiness(e, "bodyTraining.overview", cmd.verb === "晋级" ? {} : { prepare: "advance" }, view, next, void 0, createBackendRequestContext(e, "bodyTraining.prepareAdvance"), void 0, false);
			if (prepared.handled) return;
			const current = prepared.data;
			if (!current.unlocked || !current.full || current.terminal || current.actionsPaused || !current.canBreak || advanceVerb(current) !== cmd.verb) {
				await send(trainingScreen(current, "我的炼体", 1));
				return;
			}
			if (cmd.verb === "晋级") {
				const result = await runRobotBusiness(e, "bodyTraining.preview", {
					action: "breakthrough",
					stageId: current.stageId
				}, quote, next);
				if (!result.handled) await send({
					title: "炼体 · 晋级确认",
					sections: [{ lines: quoteLines(result.data, "breakthrough") }],
					footer: [{
						label: "确认晋级",
						command: "/百脉淬身 确认 " + result.data.confirmationRef,
						autoEnter: false
					}, back]
				});
				return;
			}
			if (!current.advanceRef || !validRef(current.advanceRef)) {
				await notice("关口状态已变化，请返回身况重新核对。");
				return;
			}
			params = { confirmationRef: current.advanceRef };
		} else params = cmd.kind === "confirm" ? { confirmationRef: cmd.confirmationRef } : { selectedConversion: cmd.item };
		const result = await runRobotBusiness(e, "bodyTraining.action", params, receipt, next, void 0, ctx, handleDailyLimit);
		if (!result.handled) {
			const r = result.data;
			const title = r.action === "breakthrough" ? r.promotionFailed ? "晋级失败" : r.majorPromotion ? "晋级成功" : "突破成功" : r.action === "start" ? r.settlement?.action === "settle" ? "淬炼结果" : "开始淬炼" : r.action === "settle" ? "淬炼结果" : r.action === "convert" ? "转化成功" : "百脉淬身 · 操作回执";
			const standaloneAdvance = r.action === "breakthrough" && !r.promotionFailed;
			const spent = standaloneAdvance && r.items?.length ? r.items.map((item) => `${item.name} ×${item.quantity}`).join("、") : void 0;
			await send({
				title,
				sections: [...spent ? [{
					plain: true,
					lines: [`消耗 ${spent}`]
				}] : [], { lines: receiptLines(r, standaloneAdvance) }],
				footer: [myTraining]
			});
		}
	} catch (error) {
		logger.error("百脉淬身收取回执失败", error);
		await notice("暂时无法收取回执，请查看身况核对进度。");
	}
});

//#endregion
export { res_default as default };