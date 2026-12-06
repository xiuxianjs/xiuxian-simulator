import { errorBubble, listBubble } from "../presentation/presets.js";
import { number, record, text } from "../../api/schemas/ranking-values.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/spiritPet/bestiaryRes.ts
const command = "/万灵图";
const attributes = {
	label: "返回属性面板",
	command: "/属性面板"
};
var bestiaryRes_default = onResponse(selects, async (event) => {
	const [, next] = useEvent();
	const [message] = useMessage$1();
	const target = {
		isPrivate: event.isPrivate ?? false,
		bid: event.UserId,
		bar: false
	};
	const [, filterOrPage, pageArg, ...extra] = event.MessageText.trim().replace(/^[/!！#＃]/, "").split(/\s+/);
	const discoveredOnly = filterOrPage === "已点亮";
	const filter = discoveredOnly || filterOrPage === "全部";
	const pageText = (filter ? pageArg : filterOrPage) ?? "1";
	const requested = Number(pageText);
	if (!filter && pageArg !== void 0 || extra.length || !/^[1-9]\d*$/.test(pageText) || !Number.isSafeInteger(requested)) {
		await message.send(errorBubble({
			...target,
			title: "万灵图",
			reason: "可用 /万灵图 或 /万灵图 已点亮 查看。",
			footer: [attributes]
		}));
		return;
	}
	const result = await runRobotBusiness(event, "spirit-pet.bestiary", {}, record, next);
	if (result.handled) return;
	const data = result.data;
	const entries = Array.isArray(data.entries) ? data.entries.map(record) : [];
	const discovered = entries.filter((entry) => entry.discovered === true);
	const visible = discoveredOnly ? discovered : entries;
	const pageSize = 6;
	const pages = Math.max(1, Math.ceil(visible.length / pageSize));
	const page = Math.min(requested, pages);
	const items = visible.slice((page - 1) * pageSize, page * pageSize).map((entry) => {
		const source = typeof entry.dungeonName === "string" ? entry.dungeonName : "";
		const discover = entry.discovered === true ? "已点亮" : "未点亮";
		const state = entry.enabled === true ? discover : `${discover} · 种族停用`;
		return {
			title: text(entry.name),
			lines: [`状态：${state}`, ...source ? [`来源：${source}`] : []],
			actions: source && /^[\p{L}\p{N} _·-]{1,64}$/u.test(source) ? [{
				label: "查看秘境",
				command: `/秘境详情 ${source}`
			}] : []
		};
	});
	await message.send(listBubble({
		...target,
		title: "万灵图",
		items: [
			{ lines: [`收藏：已点亮 ${discovered.length} 种 · 有效 ${number(data.activeCount)} 种`, `生命上限：+${number(data.lifeBonusBps) / 100}% · 上限 2%`] },
			...items,
			...items.length ? [] : [{ lines: discoveredOnly ? ["状态：当前没有已点亮的灵宠种族", "建议：切换到全部种族，查看可掉落的秘境。"] : ["状态：当前没有可展示的灵宠种族"] }]
		],
		header: [{
			label: discoveredOnly ? "全部种族" : "已点亮",
			command: discoveredOnly ? command : `${command} 已点亮`
		}],
		nav: {
			current: page,
			total: pages,
			count: visible.length,
			command: `${command}${discoveredOnly ? " 已点亮" : " 全部"} {page}`
		},
		footer: [attributes]
	}));
});

//#endregion
export { bestiaryRes_default as default };