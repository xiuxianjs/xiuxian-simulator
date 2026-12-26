import { buildBubble } from "../../presentation/bubble.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseSoulWashCancel } from "../../../api/bot/soul-wash-cancel.js";
import { soulWashFeedback } from "../washFeedback.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/soulArtifact/washCancel/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? e.name.startsWith("private.");
	const [, parentNext] = useEvent();
	const renderFailure = soulWashFeedback(e, "cancel");
	if (!/^[!！/#＃]?取消本命物洗涤$/.test((e.MessageText ?? "").trim())) {
		await renderFailure({
			title: "",
			heading: "",
			text: "本命物洗涤确认与取消不接收参数，请按原预览选择确认或取消。",
			buttons: [],
			advice: []
		});
		return;
	}
	const response = await runRobotBusiness(e, "soul-artifacts.wash-cancel", {}, (value) => {
		if (parseSoulWashCancel(value).status !== "cancelled" || !value || typeof value !== "object" || !("message" in value) || typeof value.message !== "string") throw new Error("本命物洗涤取消接口数据不完整");
		return {
			success: true,
			message: value.message
		};
	}, parentNext, renderFailure).catch(async () => {
		await renderFailure({
			title: "",
			heading: "",
			text: "本命物洗涤结果未获完整确认，请先核对面板、原预览与洗涤石。",
			buttons: [],
			advice: []
		});
		return { handled: true };
	});
	if (response.handled) return;
	const result = response.data;
	message.send(buildBubble({
		isPrivate,
		bid,
		title: "本命物洗涤已放弃",
		status: "done",
		sections: [{
			lines: [result.message],
			actions: [{
				label: "本命物信息",
				command: "本命物信息"
			}, {
				label: "再洗一次（不退石）",
				command: "本命物洗涤"
			}]
		}]
	}));
});

//#endregion
export { res_default as default };