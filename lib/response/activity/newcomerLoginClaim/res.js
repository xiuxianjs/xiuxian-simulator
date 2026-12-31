import { FormatGui, createQuoteMarkdown } from "../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseRobotNewcomerLogin } from "../../../api/bot/checkin-robot-query.js";
import { NEWCOMER_CONTENT_DAYS } from "../../../constants/recharge.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/activity/newcomerLoginClaim/res.ts
/**
* 新人狂欢签到指令
* 前6天仅领取当天；第7天奖励可在剩余活动期内领取一次
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const render = async (status, lines, day) => {
		const content = Format.createMarkdown().addText(`状态：${status}`).addNewline();
		content.addBlockquote(createQuoteMarkdown(lines));
		const actions = [{
			label: "查看狂欢日历",
			command: "/签到日历 狂欢"
		}];
		if (day && day <= 6) actions.push({
			label: "查看历练",
			command: `/初入仙途 ${day}`
		});
		if (day) actions.push({
			label: "返回初入仙途",
			command: "/初入仙途"
		});
		await message.send(FormatGui({
			isPrivate: e.isPrivate ?? false,
			bid: e.UserId,
			title: "【初入仙途】新人狂欢签到",
			content,
			footer: [actions, [{
				label: "返回签到概览",
				command: "/签到概览"
			}]]
		}));
	};
	const feedback = async (text) => {
		const [first, ...details] = text.split("\n");
		if (first.includes("试炼期已过")) await render("活动已结束", [first.replace("，活动截止：", "。\n活动截止："), ...details]);
		else if (first.includes("已过期")) await render("奖励已过期", [first, ...details]);
		else if (first.includes("已领取")) await render("已领取", [first, ...details]);
		else if (first.includes("本次未领取") || first.includes("尚未解锁") || first.includes("踏入仙途")) await render("暂不可领取", [first, ...details]);
		else await render("结果待核对", ["请查看狂欢日历核对领取状态，避免重复提交。", ...details]);
	};
	try {
		const loaded = await runRobotBusiness(e, "checkin.newcomer-login", {}, parseRobotNewcomerLogin, next, (reply) => feedback(reply.text));
		if (loaded.handled) return;
		const result = loaded.data;
		const progress = result.activityDay ? [`活动第${result.activityDay}天 · 截止${result.deadline}`, `累计已领${result.claimedDays}/${7}档`] : [];
		const rules = ["前6天错过不可补领。", "第7天奖励可在第7–14天领取一次。"];
		if (result.code === "NO_CLAIMABLE" && !result.activityDay) {
			await render("暂无可领", rules);
			return;
		}
		if (result.code !== "OK") {
			await render("已领取", [
				result.code === "ALL_CLAIMED" ? `已完成全部${7}天签到` : result.activityDay && result.activityDay >= 7 ? "第7天奖励已领取" : "当前签到奖励已领取",
				...progress,
				...rules
			]);
			return;
		}
		const { claimDay, spiritCrystal, grantedItems } = result.data;
		const rewards = spiritCrystal > 0 ? [`灵晶×${spiritCrystal}`, ...grantedItems] : grantedItems;
		await render("领取成功", [
			`第${claimDay}天修行完成`,
			rewards.length ? `获得：${rewards.join("、")}` : "本次无奖励物品",
			...progress,
			...rules
		], claimDay);
	} catch {
		await feedback("");
	}
});

//#endregion
export { res_default as default };