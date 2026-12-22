import { buildBubble } from "../../presentation/bubble.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseSoulArtifactWashConfirm } from "../../../api/bot/soul-artifact-wash.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { soulWashFeedback } from "../washFeedback.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/soulArtifact/washConfirm/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? e.name.startsWith("private.");
	const [, parentNext] = useEvent();
	const renderFailure = soulWashFeedback(e, "confirm");
	if (!/^[!！/#＃]?确认本命物洗涤$/.test((e.MessageText ?? "").trim())) {
		await renderFailure({
			title: "",
			heading: "",
			text: "本命物洗涤确认与取消不接收参数，请按原预览选择确认或取消。",
			buttons: [],
			advice: []
		});
		return;
	}
	const response = await runRobotBusiness(e, "soul-artifacts.wash-confirm", {}, (value) => {
		return {
			success: true,
			...parseSoulArtifactWashConfirm(value)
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
		title: "本命物洗涤已保留",
		status: "done",
		sections: [{ lines: [result.message] }, {
			lines: ["查看面板："],
			actions: [{
				label: "本命物信息",
				command: "本命物信息"
			}]
		}]
	}));
});

//#endregion
export { res_default as default };