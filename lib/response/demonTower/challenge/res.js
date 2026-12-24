import { trackDemonTower } from "../../../analytics/index.js";
import { FormatGui } from "../../../utils/messageHelper.js";
import { section } from "../../presentation/sections.js";
import { errorBubble } from "../../presentation/presets.js";
import { demonTowerChallengeArguments, parseRobotDemonTowerChallenge } from "../../../api/bot/demon-tower-challenge-robot-query.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { BattleFormatGui } from "../../../utils/battleMemoryMessage.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/demonTower/challenge/res.ts
/**
* 妖塔挑战指令
* 指令：#妖塔挑战 <星级>
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const args = demonTowerChallengeArguments(e.MessageText || "");
	const invalidStar = args.stars !== null && (args.stars < 1 || args.stars > 3);
	const sendFailure = async (text) => {
		const md = Format.createMarkdown().addText(text);
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: invalidStar ? "" : "妖塔挑战",
			content: md,
			footer: []
		}));
	};
	/**
	* Render the layer-buff gap the server decided. Every number here comes from
	* the service payload; this only lays it out (gameplay-simplify: the robot
	* never infers the gap or its price).
	*/
	const sendBuffGap = async (gap) => {
		const lines = [`原因：${gap.reason}`];
		if (gap.kind === "hardGate") lines.push(`需要：累计 ${gap.required}🌟`, `现有：累计 ${gap.available}🌟`, `还差：${Math.max(0, gap.required - gap.available)}🌟`);
		else {
			if (gap.preselected) lines.push(`预选：${gap.preselected.label}（${gap.preselected.cnKey}）`);
			const others = gap.candidates.filter((item) => item.key !== gap.preselected?.key);
			if (others.length > 0) lines.push(`可选：${others.map((item) => `${item.label}（需 ${item.minStars}🌟）`).join("、")}`);
			lines.push(`现有：累计 ${gap.cumulativeStars}🌟`, `待选：${gap.pendingBuffSelections} 次`);
		}
		lines.push("说明：层间加成只在本轮生效，可随时用 /妖塔选buff 更换。");
		const actions = gap.candidates.slice(0, 3).map((buff) => ({
			label: `选择${buff.cnKey}`,
			command: `/妖塔选buff ${buff.cnKey} 1`
		}));
		await message.send(errorBubble({
			isPrivate,
			bid,
			title: `妖塔 · 需要先选${gap.missingName}`,
			reason: lines.join("\n"),
			actions,
			footer: [{
				label: "返回妖塔",
				command: gap.recoverPath || "/妖塔"
			}]
		}));
	};
	const loaded = await runRobotBusiness(e, "demon-tower.challenge", args, parseRobotDemonTowerChallenge, next, async (reply) => {
		await sendFailure(reply.text);
	}).catch(async (error) => {
		await sendFailure(error instanceof Error ? error.message : "妖塔挑战失败");
		return { handled: true };
	});
	if (loaded.handled) return;
	const result = loaded.data;
	if (result.outcome === "usage") {
		const md = Format.createMarkdown();
		md.addText("请指定挑战星级：妖塔挑战 1/2/3");
		message.send(FormatGui({
			isPrivate,
			bid,
			title: "",
			content: md
		}));
		return;
	}
	const d = result.data;
	if (d.buffNeeded) {
		await sendBuffGap(d.buffNeeded);
		return;
	}
	trackDemonTower(e.uid, d.success, {
		starsEarned: d.starsEarned,
		layerCleared: d.layerCleared,
		nextLayer: d.nextLayer
	});
	const displayLayer = d.success ? d.layerCleared ? d.nextLayer - 1 : d.nextLayer : d.nextLayer;
	const displayStage = d.success ? d.layerCleared ? 3 : d.nextStage - 1 : d.nextStage;
	const lines = [];
	if (d.success) {
		lines.push(`✦ 第 ${displayLayer} 层第 ${displayStage} 关 · 挑战成功！`);
		lines.push(`获得 ${d.starsEarned}🌟`);
		lines.push(`条件「${d.conditionLabel}」✓`);
		lines.push(`本关积分：+${d.scoreEarned}`);
		lines.push(`总积分：${d.totalTowerScore}`);
		lines.push(`累计星数：${d.cumulativeStars}🌟`);
		if (d.spiritStoneEarned > 0) {
			lines.push(`通层奖励：+${d.spiritStoneEarned} 灵石`);
			if (d.talentSpiritStoneBonus) lines.push(`天赋：灵石 +${d.talentSpiritStoneBonus}（已计入）`);
		}
		if (d.milestonesTriggered.length > 0) lines.push(`里程碑达成：${d.milestonesTriggered.map((item) => `${item.stars}🌟→+${item.score}`).join("、")}`);
		if (d.autoBuff) {
			lines.push("");
			lines.push(`自动加成：${d.autoBuff.label}（${d.autoBuff.cnKey}）`);
			lines.push(`说明：本层加成已自动启用，可随时用 ${d.autoBuff.revokePath} 更换。`);
		}
		if (d.allCleared) {
			lines.push("");
			lines.push("🎉 恭喜！全塔通关！");
		} else if (d.needSelectBuff) {
			lines.push("");
			lines.push("下一步：选完层间加成后，再挑战下一层。");
		} else lines.push(`下一关：第 ${d.nextLayer} 层第 ${d.nextStage} 关`);
	} else {
		lines.push(`✗ 第 ${d.nextLayer} 层第 ${d.nextStage} 关 · 挑战失败！`);
		lines.push(d.battleWinner === "A" ? `未满足三星条件「${d.conditionLabel}」，今日闯塔结束` : "战斗落败，今日闯塔结束");
		lines.push(`本次到达：第 ${d.nextLayer} 层 | 累计 ${d.cumulativeStars}🌟 | 总积分：${d.totalTowerScore}`);
	}
	lines.push(`战斗结果：${d.battleWinner === "A" ? "你方胜利" : d.battleWinner === "B" ? "对方胜利" : "平局"}，共 ${d.battleRounds} 回合`);
	const md = Format.createMarkdown();
	const footer = [[]];
	if (d.logId) footer[0].push({
		label: "文字记录",
		command: `/查看战斗过程 ${d.logId}`
	});
	md.addText(lines.join("\n"));
	if (d.success && !d.allCleared && d.needSelectBuff) for (const buff of d.availableBuffs) md.addNewline().addBlockquote(section({
		title: buff.cnKey,
		lines: [`效果：${buff.increment === void 0 ? buff.label : `${buff.cnKey} +${buff.increment}%`}`, `需要：累计 ${buff.minStars}🌟`],
		actions: [{
			label: `选择${buff.cnKey}`,
			command: `/妖塔选buff ${buff.cnKey} 1`
		}]
	}));
	else if (d.success && !d.allCleared) md.addNewline().addBlockquote(section({
		lines: ["下一步：选择星级继续挑战。"],
		actions: [
			1,
			2,
			3
		].map((stars) => ({
			label: `继续挑战 ${stars}🌟`,
			command: `/妖塔挑战 ${stars}`
		}))
	}));
	footer.push([{
		label: "返回妖塔",
		command: "/妖塔"
	}]);
	message.send(await BattleFormatGui({
		isPrivate,
		bid,
		title: "妖塔挑战",
		content: md,
		footer
	}, [{ id: d.logId }]));
});

//#endregion
export { res_default as default };