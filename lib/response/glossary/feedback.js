import { isPrivateEvent } from "../../utils/privateEvent.js";
import { resultBubble } from "../presentation/presets.js";
import "../presentation/index.js";
import { glossaryBack, glossarySearch } from "./view.js";

//#region src/response/glossary/feedback.ts
const labels = /* @__PURE__ */ new Map([
	["/录入词典", "继续录入"],
	["/申请词典编辑权限", "申请编辑权限"],
	["/词典分类", "词典分类"]
]);
function glossaryReceipt(event, title, status, lines, actions = []) {
	return resultBubble({
		isPrivate: isPrivateEvent(event),
		bid: event.UserId,
		title,
		status,
		lines,
		actions,
		footer: [glossaryBack]
	});
}
function glossaryPending(event, title, operation) {
	return glossaryReceipt(event, title, "warn", [`状态：${operation}结果待核对。`, "说明：暂时无法确认操作结果，请核对后再决定是否操作。"], operation === "申请" ? [] : [glossarySearch]);
}
function glossaryFeedbackMessage(event, reply) {
	const safeText = (text) => /词条(?:名称|内容)包含违禁词/.test(text) ? "词条内容未通过审核，请修改后重试" : text;
	const lines = (reply.blocks?.length ? reply.blocks.map((block) => block.text) : [reply.text]).map(safeText);
	const text = lines.join("\n");
	const partial = /词典录入阶段失败|日志写入结果未确认/.test(text);
	const allowed = text.includes("已拥有词典编辑权限");
	const pending = text.includes("待审核的词典编辑申请");
	const denied = text.includes("没有词典编辑权限");
	const reviewUnavailable = text.includes("审核暂不可用");
	const reviewRejected = text.includes("未通过审核");
	const state = partial ? "结果待核对" : allowed ? "已有编辑权限" : pending ? "申请待审核" : denied ? "暂无编辑权限" : reviewUnavailable ? "审核暂不可用" : reviewRejected ? "审核拒绝" : "操作未完成";
	const actions = partial ? [glossarySearch] : reply.buttons.flatMap((button) => {
		const label = labels.get(button.command);
		if (!label || button.command === "/录入词典" && (pending || denied)) return [];
		return [{
			label,
			command: button.command,
			autoEnter: false
		}];
	});
	return glossaryReceipt(event, "词典编辑", partial || pending ? "warn" : allowed ? "done" : "fail", [
		"状态：" + state,
		...lines,
		...partial ? ["说明：请核对词条及已有记录后再操作。"] : []
	], actions);
}

//#endregion
export { glossaryFeedbackMessage, glossaryPending, glossaryReceipt };