import { listBubble } from "../presentation/presets.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { number, record, text } from "../../api/schemas/ranking-values.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/leaderboard/spiritPetPowerRes.ts
const title = "灵宠战力榜";
const command = "/灵宠战力榜";
const formatPower = new Intl.NumberFormat("zh-CN");
function parseSpiritPetPowerRanking(data) {
	const payload = record(data);
	if (!Array.isArray(payload.items)) throw new Error("灵宠战力榜缺少榜单条目");
	return {
		page: number(payload.page),
		totalPages: number(payload.totalPages),
		total: number(payload.total),
		items: payload.items.map((entry) => {
			const row = record(entry);
			return {
				rank: number(row.rank),
				species: text(row.species),
				realm: text(row.realm),
				owner: text(row.owner),
				power: number(row.power)
			};
		})
	};
}
var spiritPetPowerRes_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const input = e.MessageText?.trim().match(/^[!！/#＃]?\s*灵宠战力榜(?:\s*(\d+))?$/u);
	if (!input) {
		next();
		return;
	}
	const [message] = useMessage$1();
	const frame = {
		title,
		bid: e.UserId,
		isPrivate: e.isPrivate ?? false,
		footer: [{
			label: "返回排行榜",
			command: "/排行榜"
		}]
	};
	const page = Number(input[1] ?? 1);
	if (!Number.isSafeInteger(page) || page < 1) {
		await message.send(listBubble({
			...frame,
			items: [{ lines: ["用法：/灵宠战力榜 [页码]"] }]
		}));
		return;
	}
	try {
		const response = await runRobotBusiness(e, "leaderboard.spirit-pet-power", { page }, parseSpiritPetPowerRanking, next);
		if (response.handled) return;
		const { items, page: current, totalPages, total } = response.data;
		await message.send(listBubble({
			...frame,
			items: items.length > 0 ? items.map((row) => ({
				title: row.species,
				lines: [
					`排名：第 ${row.rank} 名`,
					`战力：${formatPower.format(row.power)} · 境界：${row.realm}`,
					`主人：${row.owner || "道友"}`
				]
			})) : [{ lines: ["状态：当前暂无上榜灵宠"] }],
			nav: totalPages > 1 ? {
				current,
				total: totalPages,
				count: total,
				command: `${command} {page}`
			} : void 0
		}));
	} catch {
		await message.send(listBubble({
			...frame,
			items: [{ lines: ["状态：灵宠战力榜暂不可用，请稍后再试"] }]
		}));
	}
});

//#endregion
export { spiritPetPowerRes_default as default };