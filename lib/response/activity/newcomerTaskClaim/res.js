import { FormatGui } from "../../../utils/messageHelper.js";
import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseRobotNewcomerTaskReward } from "../../../api/bot/newcomer-activity.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { Format, logger, onResponse, useEvent } from "alemonjs";

//#region src/response/activity/newcomerTaskClaim/res.ts
/**
* 新人任务领取指令
* 批领已达标奖励，兼容旧消息中的单档指令
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const match = e.MessageText.trim().match(/^[/!！#＃]?新人任务领取\s+(全部|\d+)$/u);
	const all = match?.[1] === "全部";
	const footer = all ? [{
		label: "返回新人狂欢",
		command: "/新人狂欢"
	}] : [];
	try {
		const taskConfigId = match && !all ? parseInt(match[1], 10) : null;
		const loaded = await runRobotBusiness(e, "newcomer-activity.claim-task", all ? { claimAll: true } : { taskConfigId }, (value) => {
			const result = parseRobotNewcomerTaskReward(value);
			if (all && !result.claimedCount) throw new Error("缺少批领档数");
			return result;
		}, next, async (reply) => {
			await message.send(FormatGui({
				isPrivate,
				bid,
				title: "",
				content: Format.createMarkdown().addText(reply.text),
				footer
			}));
		});
		if (loaded.handled) return;
		const reward = loaded.data;
		const rewardParts = [];
		if (reward.spiritCrystal > 0) rewardParts.push(`灵晶×${reward.spiritCrystal}`);
		if (reward.vipExpYuan > 0) rewardParts.push(`VIP经验+${reward.vipExpYuan}`);
		const rewardText = rewardParts.join("、") || "无";
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "新人狂欢",
			status: "done",
			footer,
			sections: [{ lines: [all ? `已领取 ${reward.claimedCount} 档历练奖励` : "任务里程碑奖励领取成功！", `获得：${rewardText}`] }]
		}));
	} catch (error) {
		logger.error("领取新人任务奖励失败:", error);
		const md = Format.createMarkdown();
		md.addText(all ? "领取结果暂未确认，请返回初入仙途核对。" : "领取失败，请稍后再试。");
		message.send(FormatGui({
			isPrivate,
			bid,
			title: "",
			content: md,
			footer
		}));
	}
});

//#endregion
export { res_default as default };