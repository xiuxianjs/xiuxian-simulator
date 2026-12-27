import { parseGuildStorylineRecords } from "../../../api/bot/queries.js";
import { selects } from "../../config.js";
import { back, home, runStory } from "./view.js";
import { Format, onResponse } from "alemonjs";

//#region src/response/guild/storyline/recordsRes.ts
var recordsRes_default = onResponse(selects, (e) => runStory(e, "guild.storyline-records", {}, parseGuildStorylineRecords, (data) => {
	const md = Format.createMarkdown();
	md.addBold("【宗门主线记录】");
	md.addNewline();
	md.addText(`宗门：${data.guildName} · ${data.guildLevel}级`);
	md.addNewline();
	md.addNewline();
	if (data.records.length === 0) md.addText("今日还没有挑战记录");
	else data.records.forEach((record) => {
		md.addBlockquote(Format.createMarkdown().addText(`第${record.attemptNo}次 · 第${record.stageIndex}关 · 伤害${record.damageDealt} · 参与点${record.participationPoint} · ${record.replay ? "重打" : record.isEffective ? "有效" : "无效"} · ${record.battleResult ? "胜" : "负"}`));
		md.addNewline();
	});
	return {
		title: "今日挑战",
		content: md,
		footer: [back, home]
	};
}));

//#endregion
export { recordsRes_default as default };