import { listBubble } from "../../presentation/presets.js";
import { formatGameTime } from "../../../utils/gameTime.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseRobotGuildEssences } from "../../../api/bot/guild-content-robot-query.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { backToGuild } from "../memberView.js";
import { guildContentView } from "../contentView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/guild/viewEssences/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const match = (e.MessageText ?? "").trim().match(/^[!！/#＃]?宗门精华(?:\s+(\d+))?$/);
	let page = match?.[1] ? parseInt(match[1], 10) : 1;
	if (page < 1 || !Number.isInteger(page)) page = 1;
	const refresh = (p) => ({
		label: "刷新",
		command: "/宗门精华 " + (Number.isSafeInteger(p) && p > 0 ? p : 1)
	});
	const view = guildContentView(e, "guild.essences", "宗门精华", false, [refresh(page)]);
	try {
		const loaded = await runRobotBusiness(e, "guild.essences", { page }, parseRobotGuildEssences, next, view.render, void 0, view.handleError);
		if (loaded.handled) return;
		const data = loaded.data;
		await message.send(listBubble({
			...view.frame,
			title: "宗门精华 · " + (data.guildName ?? "未知宗门"),
			items: [{
				plain: true,
				lines: [
					data.total ? "状态：共 " + data.total + " 条精华。" : "状态：暂无精华内容。",
					"管理权限：长老及以上或有授权的代理宗主。",
					"上限：20条。"
				]
			}, ...data.essences.map((item) => ({
				title: "精华",
				id: item.id,
				lines: [
					"创建者：" + item.creatorName,
					"时间：" + formatGameTime(item.createdAt),
					item.content
				],
				actions: [{
					label: "移除",
					command: "/移除精华 " + item.id
				}]
			}))],
			nav: data.totalPages > 1 ? {
				current: data.currentPage,
				total: data.totalPages,
				count: data.total,
				command: "/宗门精华 {page}"
			} : void 0,
			footer: [[refresh(data.currentPage), {
				label: "添加精华",
				command: "/添加精华"
			}], [backToGuild]]
		}));
	} catch {
		await view.pending();
	}
});

//#endregion
export { res_default as default };