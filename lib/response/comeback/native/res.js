import { FormatGui } from "../../../utils/messageHelper.js";
import { buildBubble } from "../../presentation/bubble.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseNativeComebackOverview } from "../../../api/bot/native-comeback.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { routine } from "../../taskPanel/routine.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/comeback/native/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const renderFailure = async (text) => {
		const content = Format.createMarkdown();
		content.addText(text);
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: "回归活动",
			content,
			footer: [{
				label: "我的信息",
				command: "/我的信息"
			}]
		}));
	};
	let data;
	try {
		const loaded = await runRobotBusiness(e, "native-comeback.overview", {}, parseNativeComebackOverview, next, (reply) => renderFailure(reply.text));
		if (loaded.handled) return;
		data = loaded.data;
	} catch (error) {
		await renderFailure(error instanceof Error ? error.message : "加载本服回归活动失败");
		return;
	}
	const lines = [];
	if (!data.enabled) lines.push("本服回归活动暂未开启。");
	else if (!data.current) lines.push("当前未触发本服回归活动。", `小回归：沉默${data.rules.smallSilentDays}天及以上`, `大回归：沉默${data.rules.largeSilentDays}天及以上`);
	else {
		const current = data.current;
		lines.push(`${current.comebackTypeText} · 离开 ${current.silentDays} 天`);
		if (current.commercialGift) lines.push(...current.commercialGift.split("\n"));
		lines.push(`活动剩余 ${current.remainingText} · 修为 +${current.expBonusPercent}%`);
		if (current.signIn.days.length) {
			lines.push(`回归签到 · 今日第 ${current.signIn.currentDayIndex} 天`);
			for (const day of current.signIn.days) lines.push(`第${day.dayIndex}天【${day.statusText}】${day.rewardsPreviewText}`);
		}
	}
	const footer = [];
	if (data.current?.signIn.canClaimToday) footer.push(routine);
	if (isPrivate) footer.push({
		label: "我的优惠券",
		command: "/我的优惠券"
	});
	else if (data.current?.commercialGift) lines.push("私聊发送 /我的优惠券 查看可用券。");
	footer.push({
		label: "我的信息",
		command: "/我的信息"
	});
	await message.send(buildBubble({
		isPrivate,
		bid,
		title: "回归活动",
		bar: false,
		sections: [{ lines }],
		footer
	}));
});

//#endregion
export { res_default as default };