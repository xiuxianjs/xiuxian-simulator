import { buildBubble } from "../../presentation/bubble.js";
import { createBackendRequestContext } from "../../../api/bot/context.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendTreasureEffects } from "../../treasureEffects.js";
import { parseMeditationEnd } from "../../../api/bot/meditation.js";
import "../../../api/index.js";
import { selects } from "../../config.js";
import { loadFinalBusiness } from "../../finalBusiness.js";
import { sendOnboardingFollowup } from "../../onboarding/followup.js";
import App from "../../../response-apps/meditation/end/app.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/meditation/end/res.ts
/**
* 闭关结束指令处理器
* 指令：/出关
*
* 结束闭关，按已闭关时间结算真气与修为
*/
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const sendText = async (text) => {
		await message.send(buildBubble({
			isPrivate,
			bid,
			title: "闭关",
			status: "fail",
			sections: [{ lines: [text] }]
		}));
	};
	const business = await loadFinalBusiness(e, next, "meditation.end", {}, parseMeditationEnd);
	if (business.handled) return;
	const uid = e.uid;
	const result = await App({
		load: business.load,
		uid,
		bid,
		messageText: e.MessageText,
		request: createBackendRequestContext(e)
	});
	if (result.code === "LOAD_FAILED") {
		await sendText(result.data.message);
		return;
	}
	const { data } = result;
	if (!data.success) {
		await sendText(data.message);
		return;
	}
	const lines = [
		`已修炼 ${data.elapsedText}`,
		`本次获得修为：${data.normalExperienceGained ?? data.creditedExperience ?? data.expGained ?? 0}`,
		`本次获得真气：${data.qiGained ?? 0}`
	];
	if (data.experienceCapReached) lines.push("已达到当前境界的修为积累上限。");
	if (data.boost) {
		lines.push(`本次加速费用：${data.boost.consumedStone}灵石`);
		if (data.boost.refundedStone > 0) lines.push(`历史预付退回：${data.boost.refundedStone}灵石`);
	}
	if (data.bonusLines?.length) lines.push("本轮加成：", ...data.bonusLines.map((line) => `· ${line}`));
	if (data.rewardNotice) lines.push(data.rewardNotice);
	const receipt = Format.createMarkdown();
	receipt.addText(lines.join("\n"));
	appendTreasureEffects(receipt, data.treasureEffects);
	if (await sendOnboardingFollowup(e, business, "闭关结束", receipt)) return;
	const sections = [{ lines }];
	for (const notice of data.treasureEffects ?? []) sections.push({ lines: [notice.description, ...notice.benefits.map((benefit) => ({ bold: benefit }))] });
	await message.send(buildBubble({
		isPrivate,
		bid,
		title: "闭关结束",
		sections,
		footer: [{
			label: "继续闭关",
			command: "闭关"
		}]
	}));
});

//#endregion
export { res_default as default };