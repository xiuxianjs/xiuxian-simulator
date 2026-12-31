import { FormatGui } from "../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { activityClaimFailureText, parseRobotActivityClaim } from "../../api/bot/activity-points-robot.js";
import { claimStatus, receiptFooter } from "./rewardReceipt.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/activityPoints/claimTier.ts
const claimTier = (type) => onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const title = type === "daily" ? "日常活跃" : "周常活跃";
	const match = e.MessageText?.match(new RegExp(`领取${title}奖励\\s+(\\d+)`));
	const points = Number(match?.[1]);
	const args = match ? {
		mode: "claim",
		requiredPoints: points
	} : { mode: "usage" };
	const render = async (text, success = false) => {
		const status = success ? "领取成功" : claimStatus(text);
		const detail = status === "结果待核对" && !text.includes("待核对") ? text + "\n请先查看任务核对领取状态。" : text;
		const content = Format.createMarkdown().addText("状态：" + status).addNewline().addText(detail);
		await message.send(FormatGui({
			isPrivate: e.isPrivate ?? false,
			bid: e.UserId,
			title,
			content,
			footer: receiptFooter(title)
		}));
	};
	try {
		const loaded = await runRobotBusiness(e, `activity-points.claim-${type}`, args, parseRobotActivityClaim, next, (reply) => render(reply.text));
		if (loaded.handled) return;
		const { userName, requiredPoints, rewards, treasureMapBackfillOnly } = loaded.data;
		const rewardText = rewards.map((reward) => `${reward.name}×${reward.amount}`).join("、") || "无";
		await render(`【${userName}】${treasureMapBackfillOnly ? "补领藏宝图成功，原宝箱奖励不重复发放" : `领取${title}奖励成功`}！\n🎯 活跃度阈值：${requiredPoints}\n奖励：${rewardText}`, true);
	} catch (error) {
		await render(activityClaimFailureText(error, type, points));
	}
});

//#endregion
export { claimTier };