import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { errorBubble, listBubble } from "../../presentation/presets.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { resolveRobotTargetFromArg } from "../../../utils/targetUid.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseTargetSuggestions } from "../../targetSuggestions.js";
import { parseBattlePowerComparison } from "../../../api/bot/battle-power-comparison.js";
import PowerComparisonReport from "../../../img/views/PowerComparisonReport.js";
import { Format, ResultCode, logger, onResponse, useEvent, useMention } from "alemonjs";
import { renderComponentIsHtmlToBuffer } from "jsxp";

//#region src/response/message/powerComparison/res.ts
const back = {
	label: "返回我的资料",
	command: "/我的资料"
};
const input = {
	label: "输入 UID",
	command: "/战力对比 ",
	autoEnter: false
};
const choose = {
	label: "选择道友",
	command: "/战力对比"
};
const reasons = {
	self: "你选中了自己的角色。选择另一位道友即可对比。",
	hidden: "这位道友已隐藏资料。可以换一位道友查看报告。",
	notFound: "未找到这位道友。请核对 UID 或重新选择。"
};
const response = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [mention] = useMention();
	const [, next] = useEvent();
	const bubble = {
		title: "战力对比",
		bid: e.UserId,
		isPrivate: isPrivateEvent(e)
	};
	try {
		const [, ...args] = (e.MessageText ?? "").trim().split(/\s+/u);
		const target = await resolveRobotTargetFromArg(args.join(" "), mention);
		const result = await runRobotBusiness(e, "profile.powerComparison", {
			target,
			suggestTargets: true
		}, (value) => parseTargetSuggestions(value, parseBattlePowerComparison), next);
		if (result.handled) return;
		if (result.data.mode === "suggestions") {
			await message.send(listBubble({
				...bubble,
				items: [{ lines: ["状态：选择一位道友，或输入 UID 直接出图。"] }, ...result.data.ids.map((uid) => ({
					title: "道友",
					id: uid,
					lines: [],
					actions: [{
						label: "对比",
						command: `/战力对比 ${uid}`
					}]
				}))],
				footer: [input, back]
			}));
			return;
		}
		const report = result.data.result;
		if (report.status !== "ready") {
			await message.send(errorBubble({
				...bubble,
				reason: reasons[report.status],
				footer: [choose, back]
			}));
			return;
		}
		const image = await renderComponentIsHtmlToBuffer(PowerComparisonReport, { data: report }, { selector: "#root" });
		if (!Buffer.isBuffer(image)) throw new Error("战力对比报告未生成");
		if (!(await message.send({ format: Format.create().addImage(image) })).some((receipt) => receipt.code === ResultCode.Ok)) throw new Error("战力对比报告未送达");
	} catch (error) {
		logger.error(error);
		await message.send(errorBubble({
			...bubble,
			reason: "报告生成或发送失败，可以重新选择道友。",
			footer: [choose, back]
		}));
	}
});

//#endregion
export { response as default };