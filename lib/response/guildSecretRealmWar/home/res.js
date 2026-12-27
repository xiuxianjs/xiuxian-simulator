import { parseGameTime } from "../../../utils/gameTime.js";
import { parseBackendSecretRealmHome } from "../../../api/bot/guild-secret-realm-war.js";
import { selects } from "../../config.js";
import { guild, list, runWar } from "../warView.js";
import { onResponse } from "alemonjs";

//#region src/response/guildSecretRealmWar/home/res.ts
var res_default = onResponse(selects, (e) => runWar(e, "secret-realm.home", {}, parseBackendSecretRealmHome, (data) => {
	const d = data.display;
	const start = parseGameTime(data.activeStart);
	const end = parseGameTime(data.activeEnd);
	const time = start && end ? start.format("MM-DD HH:mm") + " ~ " + end.format("MM-DD HH:mm") + "（北京时间）" : data.activeStart + " ~ " + data.activeEnd;
	const sections = [{ lines: [
		"状态：" + (data.isActive ? d.statusLabel : "活动未开放 · " + d.statusLabel),
		"开放：" + time,
		...data.guildId ? ["宗门：" + data.guildName + " #" + data.guildId + " · " + data.memberRoleName] : [],
		...d.membershipNotice ? [d.membershipNotice] : [],
		...data.isActive ? ["攻击次数：" + d.attackRemaining + "/" + data.maxAttack + "（本周剩余）"] : []
	] }];
	if (data.guildId) sections.push({
		title: "参战条件",
		lines: [
			"开放期间可挑战未冻结的阵位，不能攻击自己占领的位置。",
			"仅挑战玩家占领的阵位消耗次数，挑战NPC不扣次数。",
			...d.participationNotice ? [d.participationNotice] : []
		]
	});
	if (d.activeOwnedText !== null) sections.push({
		title: "当前战况",
		lines: [
			"本期战果：" + d.activeOwnedText,
			"灵脉加持：" + d.outputMultiplierText + "倍",
			"惠及宗门挖矿灵石、灵田普通材料收成、打坐／闭关修为；原有秘境收益加成保留。"
		]
	});
	const active = data.activeData;
	if (Array.isArray(active?.scoreboard) && active.scoreboard.length) sections.push({
		title: "灵脉积分",
		lines: active.scoreboard.slice(0, 3).map((item) => item.name + " #" + item.realmNo + " · 本宗" + item.myGuildPoints + "分\n领先：" + (item.winnerGuildName?.trim() ? item.winnerGuildName : "无人占领") + " " + item.winnerPoints + "分")
	});
	if (d.settledOwnedText !== null) {
		const settled = data.settledData;
		const status = d.canPromptClaim ? "可领取" : settled?.claimed ? "已领取" : settled?.eligibleJoin === false ? "结算后加入，不能领取" : settled?.reward === 0 ? "暂无可领取奖励" : "暂不可领取";
		sections.push({
			title: "结算奖励",
			lines: [
				"状态：" + status,
				"上期战果：" + d.settledOwnedText,
				(d.canPromptClaim ? "可领灵晶：" : "结算灵晶：") + d.rewardText
			],
			actions: d.canPromptClaim ? [{
				label: "领取奖励",
				command: "/灵脉攻防战领取奖励",
				autoEnter: false
			}] : []
		});
	}
	return {
		sections,
		footer: [list, guild]
	};
}));

//#endregion
export { res_default as default };