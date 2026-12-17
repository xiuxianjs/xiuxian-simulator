import { FormatGui } from "../../utils/messageHelper.js";
import { section } from "../presentation/sections.js";
import { parsePlayerTalents } from "../../api/bot/talents.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/talents/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const md = Format.createMarkdown();
	try {
		const result = await runRobotBusiness(e, "talents.query", {}, parsePlayerTalents, next);
		if (result.handled) return;
		if (!result.data.granted) md.addText("当前存档尚未发放天赋，老玩家将在后续更新中补发。");
		else {
			const fate = result.data.fate;
			if (fate) {
				md.addBlockquote(section({
					lines: [fate.line],
					actions: fate.pending ? [{
						label: "继续选择",
						command: "/改命 继续 天赋"
					}] : []
				}));
				md.addNewline();
			}
			result.data.talents.forEach((talent) => {
				md.addBlockquote(section({
					title: `${talent.category} · ${talent.name}`,
					lines: [`效果：${talent.description}`, talent.enabled ? "状态：自动生效中" : "状态：暂未开启"],
					actions: fate && !fate.pending ? [{
						label: "随机刷新",
						command: `/改命 ${talent.category}`
					}, {
						label: "指定天赋",
						command: `/改命 指定 ${talent.category}`
					}] : []
				}));
				md.addNewline();
			});
		}
	} catch {
		md.addText("查询天赋失败，请稍后重试。");
	}
	message.send(FormatGui({
		isPrivate: e.isPrivate ?? false,
		bid: e.UserId,
		title: "我的天赋",
		content: md,
		footer: [{
			label: "我",
			command: "/我"
		}]
	}));
});

//#endregion
export { res_default as default };