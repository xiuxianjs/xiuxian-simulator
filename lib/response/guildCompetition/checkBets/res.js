import { FormatGui } from "../../../utils/messageHelper.js";
import { formatGameTime } from "../../../utils/gameTime.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseCompetitionBets } from "../../../api/bot/competition-bets-query.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/guildCompetition/checkBets/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const send = async (content) => {
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: "宗门大比 · 押注记录",
			content,
			footer: [[{
				label: "刷新记录",
				command: "/查看押注记录"
			}], [{
				label: "返回大比",
				command: "/宗门大比"
			}]]
		}));
	};
	const failure = () => send(Format.createMarkdown().addText("状态：加载失败").addNewline().addText("请刷新押注记录。"));
	const loaded = await runRobotBusiness(e, "competition.bets", {}, parseCompetitionBets, next, failure).catch(async () => {
		await failure();
		return { handled: true };
	});
	if (loaded.handled) return;
	const { bets, materialized } = loaded.data;
	const md = Format.createMarkdown();
	if (!bets.length) md.addText(materialized ? "暂无押注记录" : "本期赛程未开放");
	const betStatusName = (s) => {
		switch (Number(s)) {
			case 0: return "未结算";
			case 1: return "✅已中奖";
			case 2: return "❌未中奖";
			case 3: return "本金已退还";
			default: return `未知(${Number(s)})`;
		}
	};
	for (const b of bets) {
		const row = Format.createMarkdown().addBold(`${b.guildName ?? "宗门"} #${b.guildId}`).addNewline().addText(`押注：${b.betAmount}灵石 · 赔率：${b.odds.toFixed(2)}`).addNewline().addText("时间：" + formatGameTime(b.createdAt)).addNewline().addText("状态：" + betStatusName(b.status));
		if (b.status === 1) row.addNewline().addText("中奖金额：" + b.winAmount + "灵石");
		md.addBlockquote(row);
	}
	await send(md);
});

//#endregion
export { res_default as default };