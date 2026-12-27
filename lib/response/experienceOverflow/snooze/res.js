import { resultBubble } from "../../presentation/presets.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/experienceOverflow/snooze/res.ts
function parseResult(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("修为溢出提醒设置响应不完整");
	const data = value;
	if (typeof data.snoozed !== "boolean") throw new Error("修为溢出提醒设置响应不完整");
	return {
		snoozed: data.snoozed,
		...typeof data.until === "string" ? { until: data.until } : {},
		...typeof data.message === "string" ? { message: data.message } : {}
	};
}
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, parentNext] = useEvent();
	try {
		const response = await runRobotBusiness(e, "experience.overflow-snooze", {}, parseResult, parentNext);
		if (response.handled) return;
		if (!response.data.snoozed) throw new Error(response.data.message ?? "今日提醒未关闭");
		await message.send(resultBubble({
			isPrivate,
			bid,
			title: "修为溢出提醒",
			status: "done",
			lines: [response.data.message ?? "今日修为溢出将不再提醒，明日自动恢复。", ...response.data.until ? [`恢复时间：${response.data.until}`] : []],
			footer: [{
				label: "返回",
				command: "/我"
			}]
		}));
	} catch {
		await message.send(resultBubble({
			isPrivate,
			bid,
			title: "修为溢出提醒",
			status: "warn",
			lines: ["状态：暂时无法关闭今日提醒，请稍后再试。"],
			footer: [{
				label: "返回",
				command: "/我"
			}]
		}));
	}
});

//#endregion
export { res_default as default };