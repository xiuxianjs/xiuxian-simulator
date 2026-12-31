import { FormatGui } from "../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice } from "../../middlewareReply.js";
import { achievementRecoveryTips } from "../../achievementRecovery.js";
import { selects } from "../../config.js";
import { sendAchievementRegistrationPrompt } from "../registrationPrompt.js";
import { sendFifthLayerLockedPage } from "../../access/fifthLayerView.js";
import "../../access/fifthLayer.js";
import App from "../../../response-apps/achievements/claimAll/app.js";
import { Format, logger, onResponse, useEvent } from "alemonjs";

//#region src/response/achievements/claimAll/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const footer = [
		{
			label: "师门成就",
			command: "/成就 师门"
		},
		{
			label: "我的称号",
			command: "/我的称号"
		},
		{
			label: "返回师门",
			command: "/我的师门"
		}
	];
	try {
		const result = await App({
			event: e,
			next
		});
		if (!result) return;
		if (result.code === "LOCKED") {
			sendFifthLayerLockedPage({
				bid,
				isPrivate,
				message,
				title: "成就奖励",
				realmName: result.data.realmName
			});
			return;
		}
		const md = Format.createMarkdown();
		const master = result.code === "OK" && result.data.claimed.some((item) => item.category === "master");
		if (result.code === "INVALID_USER") {
			await sendAchievementRegistrationPrompt(message, isPrivate, bid, "成就奖励");
			return;
		} else if (result.code === "NO_CLAIMABLE") {
			md.addText("当前没有可领取的成就奖励。");
			appendMiddlewareAdvice(md, achievementRecoveryTips("achievements.claim-all", "当前没有可领取的成就奖励。"));
		} else if (result.code !== "OK") {
			md.addText("状态：结果待核对 · 成就领取结果未获完整确认，请先核对进度和奖励。");
			appendMiddlewareAdvice(md, achievementRecoveryTips("achievements.claim-all", "一键领取成就失败，请稍后再试。"));
		} else {
			md.addBold(`全部分类 · 成功领取 ${result.data.claimedCount} 个成就奖励`);
			md.addNewline();
			for (const item of result.data.claimed) {
				md.addBlockquote(Format.createMarkdown().addText(`【${item.categoryLabel}】${item.achievementName}`));
				if (item.rewardText) md.addBlockquote(Format.createMarkdown().addText(`获得：${item.rewardText}`));
			}
		}
		message.send(FormatGui({
			isPrivate,
			bid,
			title: "成就奖励",
			content: md,
			footer: master || result.code !== "OK" ? footer : void 0
		}));
	} catch (error) {
		logger.error("一键领取成就失败:", error);
		const md = Format.createMarkdown();
		md.addText("状态：结果待核对 · 成就领取结果未获完整确认，请先核对进度和奖励。");
		appendMiddlewareAdvice(md, achievementRecoveryTips("achievements.claim-all", "一键领取成就失败，请稍后再试。"));
		message.send(FormatGui({
			isPrivate,
			bid,
			title: "成就奖励",
			content: md,
			footer
		}));
	}
});

//#endregion
export { res_default as default };