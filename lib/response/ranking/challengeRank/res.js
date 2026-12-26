import { FormatGui } from "../../../utils/messageHelper.js";
import { buildBubble } from "../../presentation/bubble.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { compactTreasureEffects } from "../../treasureEffects.js";
import { parseRobotTowerChallenge, rankingChallengeArgument } from "../../../api/bot/ranking-robot-query.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { buildBattleBubble } from "../../../utils/battleMemoryMessage.js";
import { settledExperienceEffectLines } from "../../dungeon/experienceBonus.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/ranking/challengeRank/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	let result;
	try {
		const loaded = await runRobotBusiness(e, "ranking.challenge", { rankArg: rankingChallengeArgument(e.MessageText || "") }, parseRobotTowerChallenge, next, async (reply) => {
			await message.send(FormatGui({
				isPrivate,
				bid,
				title: "",
				content: Format.createMarkdown().addText(reply.text),
				footer: reply.buttons.length ? reply.buttons : void 0
			}));
		});
		if (loaded.handled) return;
		result = loaded.data;
	} catch (error) {
		message.send(FormatGui({
			isPrivate,
			bid,
			title: "",
			content: Format.createMarkdown().addText(error instanceof Error ? error.message : "挑战排名失败，请稍后再试")
		}));
		return;
	}
	if (result.code === "PARAM_ERROR") {
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "",
			sections: [{ lines: ["请输入正确的格式：/挑战排名 [排名]"] }]
		}));
		return;
	}
	const data = result.data;
	const sections = [{ lines: [
		{ bold: data.battle.winner === "A" ? "挑战成功！" : "挑战失败" },
		data.message,
		`修为：${data.experienceGained}`,
		...settledExperienceEffectLines(data.experienceBonusText),
		`声望 +${data.reputationGained}`,
		`总回合数：${data.battle.rounds}；胜利方：${data.battle.winner === "A" ? "你方" : "对方"}`
	] }];
	for (const line of compactTreasureEffects(data.treasureEffects)) sections.push({ lines: [line] });
	message.send(buildBattleBubble({
		isPrivate,
		bid,
		title: "",
		sections,
		footer: [
			...data.logId ? [{
				label: "文字记录",
				command: `/查看战斗过程 ${data.logId}`
			}] : [],
			{
				label: "通天塔",
				command: "/通天塔"
			},
			{
				label: "首通奖励",
				command: "/首通排名奖励"
			}
		]
	}, [{ id: data.logId }]));
});

//#endregion
export { res_default as default };