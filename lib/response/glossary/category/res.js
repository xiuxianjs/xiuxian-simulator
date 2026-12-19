import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseCategoryParams, parseRobotGlossaryView } from "../../../api/bot/glossary-robot-query.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { glossaryBack, glossaryCategory, glossaryEdit, glossaryEntry, glossarySearch } from "../view.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/glossary/category/res.ts
const categoryPageSize = 6;
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const { category, page } = parseCategoryParams(e.MessageText ?? "");
	const frame = {
		isPrivate: isPrivateEvent(e),
		bid: e.UserId,
		title: "词典分类",
		bar: false
	};
	const footer = [[glossarySearch, glossaryCategory], [...glossaryEdit, glossaryBack]];
	const failure = () => message.send(buildBubble({
		...frame,
		sections: [{ lines: ["状态：词典分类暂时无法加载，请稍后再试。"] }],
		footer: [[glossarySearch, glossaryCategory], [glossaryBack]]
	}));
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "glossary.category", {
			keyword: "",
			category: category ?? "",
			page
		}, (value) => parseRobotGlossaryView(value, "category"), next, async () => {
			await failure();
		});
	} catch {
		await failure();
		return;
	}
	if (loaded.handled) return;
	const view = loaded.data;
	const policy = view.policy;
	const selected = policy.categories.find((item) => item === category);
	if (!selected || !policy.categoryValid) {
		const total = Math.max(1, Math.ceil(policy.categories.length / categoryPageSize));
		const current = category || !Number.isSafeInteger(page) ? 1 : Math.min(total, Math.max(1, page));
		const items = policy.categories.slice((current - 1) * categoryPageSize, current * categoryPageSize).map((name) => ({
			title: name,
			lines: [],
			actions: [{
				label: "查看分类",
				command: `/词典分类 ${name}`,
				autoEnter: false
			}]
		}));
		await message.send(buildBubble({
			...frame,
			sections: [...category ? [{ lines: ["状态：请选择下方可用分类。"] }] : [], ...items.length ? items : [{ lines: ["状态：暂无可用分类。"] }]],
			nav: total > 1 ? {
				current,
				total,
				command: "/词典分类 p{page}",
				autoEnter: false
			} : void 0,
			footer: [[glossarySearch, ...glossaryEdit], [glossaryBack]]
		}));
		return;
	}
	const result = view.page;
	await message.send(buildBubble({
		...frame,
		title: "词典分类 · " + selected,
		sections: result.entries.length ? result.entries.map(glossaryEntry) : [{ lines: [result.total > 0 ? "状态：本页暂无词条。" : "状态：该分类下暂无词条。"] }],
		nav: result.totalPages > 1 ? {
			current: result.currentPage,
			total: result.totalPages,
			count: result.total,
			command: `/词典分类 ${selected} p{page}`,
			autoEnter: false
		} : void 0,
		footer
	}));
});

//#endregion
export { res_default as default };