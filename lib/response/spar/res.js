import { trackSpar } from "../../analytics/index.js";
import { commandText } from "../../utils/commandPrefix.js";
import { markdownButtonLabel } from "../../utils/buttonLabel.js";
import { FormatGui } from "../../utils/messageHelper.js";
import { buildBubble } from "../presentation/bubble.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { parseRobotSpar } from "../../api/bot/spar.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { parseTargetSuggestions, targetSuggestionsBubble } from "../targetSuggestions.js";
import { buildBattleBubble } from "../../utils/battleMemoryMessage.js";
import { fishingBlessingSuffix } from "../fishing/blessingNote.js";
import { Format, onResponse, useEvent, useMention } from "alemonjs";

//#region src/response/spar/res.ts
/**
* 比试
* 指令：比试 [玩家UID/@目标]
*
* 消耗：10 元力/次
* 每日上限：10 次
* 奖励：胜利获得 14 修为，失败获得 10 修为；每次获得 1 点熟练点
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const batch = /^[/!！#＃]?十连比试(?:\s|$)/.test(e.MessageText.trim());
	const team = /^[/!！#＃]?队伍比试(?:\s|$)/.test(e.MessageText.trim());
	const soloCommand = batch ? "十连比试" : "比试";
	const command = team ? "队伍比试" : soloCommand;
	let UID = 0;
	let targetBid;
	const [mention] = useMention();
	const uidMatch = e.MessageText.match(/(\d+)/);
	if (uidMatch) UID = Number(uidMatch[1]);
	else {
		const user = await mention.findOne();
		if (user.data && user.count) targetBid = user.data.UserId;
	}
	const [, next] = useEvent();
	const sendFailure = async (reply) => {
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: reply.title,
			content: Format.createMarkdown().addText(reply.text),
			footer: reply.buttons.length ? reply.buttons : void 0
		}));
	};
	let result;
	try {
		result = await runRobotBusiness(e, "pvp.spar", {
			targetUid: Number.isFinite(UID) ? String(UID) : null,
			targetBid: targetBid ?? null,
			suggestTargets: !team,
			...batch ? { batch: true } : {},
			...team ? { team: true } : {}
		}, (data) => parseTargetSuggestions(data, parseRobotSpar), next, async (reply) => {
			await sendFailure(reply);
		});
	} catch (error) {
		await sendFailure({
			title: "",
			text: `比试失败：${error instanceof Error ? error.message : "未知错误"}`,
			buttons: []
		});
		return;
	}
	if (result.handled) return;
	if (result.data.mode === "suggestions") {
		await message.send(targetSuggestionsBubble(e, soloCommand, result.data.ids, result.data.reason));
		return;
	}
	const data = result.data.result;
	const { winner, totalRounds, totalWaves } = data.battleResult;
	trackSpar(e.uid, winner === "A" ? "success" : winner === "B" ? "fail" : "draw", {
		targetId: data.targetUid,
		totalRounds,
		totalWaves,
		settledCount: data.settledCount
	});
	UID = data.targetUid;
	await message.send(buildBubble({
		isPrivate,
		bid,
		title: "",
		sections: [{
			plain: true,
			lines: [`${command}开始...`]
		}]
	}));
	const sections = [];
	const sideACount = data.battleResult.finalState.sideA.length;
	const sideBCount = data.battleResult.finalState.sideB.length;
	const showWave = data.battleResult.totalWaves > 1;
	sections.push({
		plain: true,
		lines: [`${command}结果`, ...batch ? [`实际结算：${data.settledCount}次（共用一场战斗结果）`] : []]
	});
	sections.push({ lines: [
		`战斗类型：${sideACount}v${sideBCount}${team ? " （队伍战）" : ""}`,
		`胜利方：${data.battleResult.winner === "A" ? "你方" : data.battleResult.winner === "B" ? "对方" : "平局"}`,
		`总回合数：${data.battleResult.totalRounds}`
	] });
	if (showWave) sections.push({ lines: [`总波次：${data.battleResult.totalWaves}`] });
	sections.push({ lines: [`消耗元力：${data.hpCost}`, `今日次数：${data.newCount}/${data.dailyMax}`] });
	const experienceText = `${data.normalExperienceGained ?? (batch ? data.experience : data.expGain)}${data.normalExperienceGained !== void 0 || batch ? fishingBlessingSuffix(data.expBonusText) : data.expBonusText}`;
	sections.push({ lines: [`修为获得：+${experienceText}`] });
	for (const notice of data.treasureEffects ?? []) sections.push({ lines: [notice.description, ...notice.benefits.map((benefit) => ({ bold: benefit }))] });
	if (data.proficiencyResult?.gained) sections.push({
		lines: [`📖 比试参悟，获得 ${data.proficiencyResult.points} 点熟练点`],
		lineActions: [[{
			label: markdownButtonLabel("功法"),
			command: commandText("我的功法")
		}]]
	});
	await message.send(buildBattleBubble({
		isPrivate,
		bid,
		title: "",
		sections,
		footer: [{
			label: "文字记录",
			command: `/查看战斗过程 ${data.logId}`
		}, {
			label: team ? "继续队伍比试" : batch ? "继续十连" : "继续比试",
			command: `/${command} ${UID}`
		}]
	}, [{ id: data.logId }]));
});

//#endregion
export { res_default as default };