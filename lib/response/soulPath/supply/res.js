import { buildBubble } from "../../presentation/bubble.js";
import { parseSoulSupplyDirection } from "../../../api/bot/soul-path.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { sendMiddlewareReply } from "../../middlewareReply.js";
import { withBusinessRecovery } from "../../businessRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { getCommandArgument } from "../shared.js";
import { logger, onResponse, useEvent } from "alemonjs";

//#region src/response/soulPath/supply/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, parentNext] = useEvent();
	const soulPrivate = e.isPrivate ?? e.name?.startsWith("private.") ?? false;
	const sendResult = async (text) => {
		await message.send(buildBubble({
			isPrivate: soulPrivate,
			bid: e.UserId,
			title: "神魂补给",
			sections: [{ lines: [text] }],
			footer: [{
				label: "神魂面板",
				command: "/元婴神魂"
			}]
		}));
	};
	if (/^[!！/#＃]?神魂补给$/.test((e.MessageText ?? "").trim())) {
		await message.send(buildBubble({
			isPrivate: soulPrivate,
			bid: e.UserId,
			title: "神魂补给",
			sections: [{ lines: ["选择后续补给方向"] }],
			footer: [...[
				"自动",
				"定魂",
				"养魄",
				"悟道",
				"出窍"
			].map((label) => ({
				label,
				command: `/神魂补给 ${label}`
			})), {
				label: "神魂面板",
				command: "/元婴神魂"
			}]
		}));
		return;
	}
	const sendFailure = adviceRenderer((reply) => {
		return sendMiddlewareReply(e, withBusinessRecovery("soul-path.supply", {
			...reply,
			title: reply.title || "神魂补给"
		}), "footer");
	});
	const result = await runRobotBusiness(e, "soul-path.supply", { input: getCommandArgument(e.MessageText, "神魂补给") }, (value) => {
		const data = parseSoulSupplyDirection(value);
		if (!data.message.trim()) throw new Error("神魂补给结果不完整");
		return data;
	}, parentNext, sendFailure).catch(async (error) => {
		logger.error("[神魂补给] 设置失败:", error);
		await sendFailure({
			title: "",
			heading: "",
			text: "神魂补给设置结果未获完整确认，请先核对面板与原回执。",
			buttons: [],
			advice: []
		});
		return { handled: true };
	});
	if (result.handled) return;
	await sendResult(result.data.message);
});

//#endregion
export { res_default as default };