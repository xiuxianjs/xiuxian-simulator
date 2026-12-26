import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { sendMiddlewareReply } from "../../middlewareReply.js";
import { parseRobotKillGodTitleClaim } from "../../../api/bot/shaqi-queries.js";
import { titleRecoveryTips } from "../../titleRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/killGodList/claimTitle/res.ts
/**
* 领取杀神称号
* 指令：/领取杀神称号
*
* 条件：杀神榜上榜人数 ≥ 10，且自身是榜一
*/
const back = [{
	label: "杀神榜",
	command: "/杀神榜"
}, {
	label: "我的称号",
	command: "/我的称号"
}];
function adviceSections(tips) {
	return tips.map((tip) => ({
		lines: [tip.description],
		actions: [{
			label: tip.label,
			command: tip.command
		}]
	}));
}
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const sendFailure = async (text) => {
		await message.send(buildBubble({
			isPrivate,
			bid,
			title: "领取杀神称号",
			status: "fail",
			sections: [{ lines: [text] }, ...adviceSections(titleRecoveryTips("pvp.kill-god-title-claim", text))],
			footer: back
		}));
	};
	let result;
	try {
		result = await runRobotBusiness(e, "pvp.kill-god-title-claim", {}, (value) => {
			parseRobotKillGodTitleClaim(value);
			return value.title;
		}, next, adviceRenderer(async (reply) => {
			await sendMiddlewareReply(e, {
				...reply,
				title: "领取杀神称号",
				buttons: [...back, ...reply.buttons]
			});
		}));
	} catch {
		await sendFailure("领取失败，请稍后再试。");
		return;
	}
	if (result.handled) return;
	message.send(buildBubble({
		isPrivate,
		bid,
		title: "领取杀神称号",
		status: "done",
		sections: [{ lines: [result.data ? `已获得称号「${result.data}」` : "已获得杀神榜称号"] }],
		footer: back
	}));
});

//#endregion
export { res_default as default };