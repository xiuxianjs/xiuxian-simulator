import { FormatGui } from "../../../utils/messageHelper.js";
import { buildBubble } from "../../presentation/bubble.js";
import { formatNumber } from "../../../utils/formatHelper.js";
import { formatGameDate } from "../../../utils/gameTime.js";
import { parseWorldBossClaimAll } from "../../../api/bot/world-boss-claim.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/worldBoss/claim/res.ts
/**
* 领取凶兽奖励指令
* 指令：#领取凶兽奖励
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const sendFailure = async (text) => {
		const md = Format.createMarkdown();
		md.addText(text);
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: "",
			content: md
		}));
	};
	const loaded = await runRobotBusiness(e, "world-boss.reward-claim", {}, parseWorldBossClaimAll, next, async (reply) => {
		await sendFailure(reply.text);
	}).catch(async (error) => {
		await sendFailure(error instanceof Error ? error.message : "领取奖励失败");
		return { handled: true };
	});
	if (loaded.handled) return;
	const { items, totalStone, totalCrystal } = loaded.data;
	const lines = ["✅ 凶兽奖励领取成功"];
	for (const r of items) {
		lines.push(`${formatGameDate(r.bossDate)} · ${r.stageName} · ${r.tierName}`);
		const rewards = [];
		if (r.spiritStone > 0) rewards.push(`灵石 ×${formatNumber(r.spiritStone)}`);
		if (r.spiritCrystal > 0) rewards.push(`灵晶 ×${formatNumber(r.spiritCrystal)}`);
		lines.push(`→ ${rewards.join("、")}`);
	}
	if (items.length > 1) {
		lines.push("【合计】");
		const totals = [];
		if (totalStone > 0) totals.push(`灵石 ×${formatNumber(totalStone)}`);
		if (totalCrystal > 0) totals.push(`灵晶 ×${formatNumber(totalCrystal)}`);
		lines.push(totals.join("、"));
	}
	message.send(buildBubble({
		isPrivate,
		bid,
		title: "领取凶兽奖励",
		header: [{
			label: "返回",
			command: "/凶兽"
		}],
		sections: [{ lines }],
		footer: [{
			label: "凶兽信息",
			command: "/凶兽"
		}]
	}));
});

//#endregion
export { res_default as default };