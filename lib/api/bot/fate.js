//#region src/api/bot/fate.ts
const record = (v) => !!v && typeof v === "object" && !Array.isArray(v);
function parseFatePanel(value) {
	if (value === void 0) return;
	if (!record(value) || typeof value.pending !== "boolean" || typeof value.line !== "string") throw new Error("改命状态不完整");
	return {
		pending: value.pending,
		line: value.line
	};
}
const buttons = (v) => Array.isArray(v) && v.every((b) => record(b) && typeof b.label === "string" && typeof b.command === "string" && [...b.command].length <= 80);
function parseFateReply(v) {
	if (!record(v) || typeof v.title !== "string" || typeof v.heading !== "string" || typeof v.text !== "string" || !buttons(v.buttons) || !Array.isArray(v.advice) || v.advice.length || v.blocks !== void 0 && (!Array.isArray(v.blocks) || !v.blocks.every((b) => record(b) && typeof b.text === "string" && b.quoted === true && (b.inlineButtons === void 0 || buttons(b.inlineButtons))))) throw new Error("改命回执不完整");
	return v;
}

//#endregion
export { parseFatePanel, parseFateReply };