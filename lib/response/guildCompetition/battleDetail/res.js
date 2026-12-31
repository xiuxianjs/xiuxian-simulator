import { FormatGui } from "../../../utils/messageHelper.js";
import { formatGameTime } from "../../../utils/gameTime.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseCompetitionBattleDetail } from "../../../api/bot/competition-read-projections.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { BattleFormatGui } from "../../../utils/battleMemoryMessage.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/guildCompetition/battleDetail/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const match = (e.MessageText ?? "").trim().replace(/^(!|！|\/|#|＃)?\s*/, "").match(/^宗门大比战斗详情\s+(\d+)$/);
	if (!match) return;
	const battleId = Number(match[1]);
	const [, next] = useEvent();
	const sendFailure = async (text) => {
		const status = /record not found|记录ID无效|记录不存在/.test(text) ? "记录失效" : /无权|未参加|未加入/.test(text) ? "无法查看" : "加载失败";
		const content = Format.createMarkdown().addText("状态：" + status).addNewline().addText(text === "record not found" ? "该战斗记录已不存在。" : text);
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: "宗门大比 · 战斗详情",
			content,
			footer: [[{
				label: "返回列表",
				command: "/宗门大比战斗记录 1"
			}], [{
				label: "返回大比",
				command: "/宗门大比"
			}]]
		}));
	};
	const loaded = await runRobotBusiness(e, "competition.battle-detail", { battleIdText: String(battleId) }, parseCompetitionBattleDetail, next, async (reply) => {
		await sendFailure(reply.text);
	}).catch(async (error) => {
		await sendFailure(error instanceof Error ? error.message : "获取战斗详情失败");
		return { handled: true };
	});
	if (loaded.handled) return;
	const { stageName, battleTime, attackerName, defenderName, winnerName, isWin, battleLogId } = loaded.data;
	const md = Format.createMarkdown();
	md.addBlockquote(Format.createMarkdown().addText(`记录ID：${battleId}`).addNewline().addText(`阶段：${stageName}`).addNewline().addText(`时间：${formatGameTime(battleTime)}`).addNewline().addText(`对阵：${attackerName} VS ${defenderName}`).addNewline().addText(`结果：${isWin ? "✅ 胜利" : "❌ 失败"}（胜者：${winnerName}）`));
	const { attackerGuildId, defenderGuildId, lineup, automatic } = loaded.data;
	for (const side of ["A", "B"]) {
		const name = side === "A" ? attackerName : defenderName;
		const id = side === "A" ? attackerGuildId : defenderGuildId;
		const members = (lineup?.filter((slot) => slot.side === side) ?? []).map((slot) => `${slot.position}号位 · ${slot.name}`);
		const detail = Format.createMarkdown().addBold((side === "A" ? "进攻" : "防守") + " · " + name + (id ? " #" + id : ""));
		detail.addNewline().addText(members.length ? members.join("\n") : automatic && side === "B" ? "未配置参赛成员" : "暂无历史阵容记录");
		md.addBlockquote(detail);
	}
	if (automatic) md.addText("防守方无参赛成员，进攻方自动获胜。");
	const footer = [];
	md.addNewline();
	if (battleLogId) footer.push({
		label: "查看战报",
		command: `/查看战斗过程 ${battleLogId}`
	});
	if (!battleLogId) md.addText("暂无可查看的战报。");
	await message.send(await BattleFormatGui({
		isPrivate,
		bid,
		title: "宗门大比 - 战斗详情",
		content: md,
		footer: [footer, [{
			label: "返回列表",
			command: "/宗门大比战斗记录 1"
		}, {
			label: "返回大比",
			command: "/宗门大比"
		}]]
	}, [{ id: battleLogId }]));
});

//#endregion
export { res_default as default };