import { buildBubble } from "../../presentation/bubble.js";
import { validateBackendDeactivatedTitle } from "../../../api/bot/title-actions.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { titleRecoveryTips } from "../../titleRecovery.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { logger, onResponse, useEvent } from "alemonjs";

//#region src/response/title/deactivateTitle/res.ts
/**
* 卸下称号指令处理器
* 指令格式: /卸下称号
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
	let sections = [];
	let status = "done";
	try {
		const result = await runRobotBusiness(e, "titles.deactivate", {}, validateBackendDeactivatedTitle, next);
		if (result.handled) return;
		if (result.data.removed) sections = [{ lines: ["已卸下称号"] }];
		else {
			const reason = "当前没有佩戴称号";
			sections = [{ lines: [reason] }, ...adviceSections(titleRecoveryTips("titles.deactivate", reason))];
		}
	} catch (error) {
		logger.error("卸下称号失败:", error);
		const reason = "卸下称号失败，请稍后重试";
		status = "fail";
		sections = [{ lines: [reason] }, ...adviceSections(titleRecoveryTips("titles.deactivate", reason))];
	}
	message.send(buildBubble({
		isPrivate,
		bid,
		title: "卸下称号",
		status,
		sections,
		footer: [back]
	}));
});

//#endregion
export { response as default };