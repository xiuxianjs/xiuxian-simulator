import { buildBubble } from "../../presentation/bubble.js";
import { BackendAPIError } from "../../../api/bot/client.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { validateBackendActivatedTitle } from "../../../api/bot/title-actions.js";
import { titleRecoveryTips } from "../../titleRecovery.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { logger, onResponse, useEvent } from "alemonjs";

//#region src/response/title/activateTitle/res.ts
/**
* 佩戴称号指令处理器
* 指令格式: /佩戴称号 <编号>
*/
const back = {
	label: "我的称号",
	command: "/我的称号"
};
function adviceSections(tips) {
	return tips.map((tip) => ({
		lines: [tip.description],
		actions: [{
			label: tip.label,
			command: tip.command
		}]
	}));
}
const response = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const match = String(e.MessageText ?? "").trim().match(/^(?:!|！|\/|#|＃)?佩戴称号\s+(\d+)$/);
	const titleId = match ? Number(match[1]) : null;
	if (titleId === null || !Number.isSafeInteger(titleId) || titleId <= 0) {
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "佩戴称号",
			status: "fail",
			sections: [{ lines: ["请指定本人持有称号的记录ID，可从“我的称号”选择佩戴按钮"] }, ...adviceSections(titleRecoveryTips("titles.activate", "请指定称号编号"))],
			footer: [back]
		}));
		return;
	}
	let sections = [];
	let status = "done";
	try {
		const result = await runRobotBusiness(e, "titles.activate", { titleId }, (data) => validateBackendActivatedTitle(data, titleId), next);
		if (result.handled) return;
		sections = [{ lines: [`已佩戴称号「${result.data.title}」`] }];
	} catch (error) {
		logger.error("佩戴称号失败:", error);
		const reason = error instanceof BackendAPIError && error.status === 404 ? "称号不存在或已过期" : "佩戴称号失败，请稍后重试";
		status = "fail";
		sections = [{ lines: [reason] }, ...adviceSections(titleRecoveryTips("titles.activate", error instanceof BackendAPIError && error.status === 404 ? "称号不存在或已过期" : "佩戴称号失败"))];
	}
	message.send(buildBubble({
		isPrivate,
		bid,
		title: "佩戴称号",
		status,
		sections,
		footer: [back]
	}));
});

//#endregion
export { response as default };