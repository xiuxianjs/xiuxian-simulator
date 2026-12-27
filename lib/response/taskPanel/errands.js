import { buildBubble } from "../presentation/bubble.js";
import "../presentation/index.js";
import { partOfRoutine, routine } from "./routine.js";

//#region src/response/taskPanel/errands.ts
const errands = {
	label: "今日待办",
	command: "/任务面板 待办"
};
const category = {
	label: "分类查看",
	command: "/任务面板"
};
function paginate(rows) {
	if (rows.reduce((sum, row) => sum + row.actions.length, 0) <= 7) return [rows];
	const pages = [[]];
	let used = 0;
	for (const row of rows) {
		if (used && used + row.actions.length > 5) {
			pages.push([]);
			used = 0;
		}
		pages[pages.length - 1].push(row);
		used += row.actions.length;
	}
	return pages;
}
function errandsBubble(view, page, frame, receipt, miningBlocked = false) {
	const rows = [];
	const daily = /* @__PURE__ */ new Set();
	let reserveDaily = false;
	const commands = /* @__PURE__ */ new Map();
	const issues = /* @__PURE__ */ new Set();
	const progress = /* @__PURE__ */ new Set();
	const totals = [];
	const unavailable = /* @__PURE__ */ new Set();
	for (const tab of view.tabs) {
		if (!tab.visible || tab.tabKey === "auto") continue;
		for (const item of tab.items) {
			if (!item.visible || item.status === "COMPLETED") continue;
			if (item.status === "ERROR") {
				issues.add(item.label);
				continue;
			}
			const line = `${item.label} · ${item.statusText}`;
			if (item.status === "UNAVAILABLE") {
				if (tab.tabKey === "checkin" || item.label === "凶兽") unavailable.add(line);
				continue;
			}
			if (tab.tabKey === "activity" && item.status === "IN_PROGRESS" && ["/日常活跃", "/周常活跃"].includes(item.command ?? "")) {
				totals.push(line);
				continue;
			}
			if (!item.command) {
				if (item.status === "ACTIONABLE" || item.status === "IN_PROGRESS") progress.add(line);
				continue;
			}
			if (partOfRoutine(item.command)) {
				reserveDaily = true;
				if (!(miningBlocked && tab.tabKey === "guild" && item.label === "宗门采矿")) daily.add(line);
				continue;
			}
			const shortcut = item.command.startsWith("/一键领取") || item.command === "/领取宗门俸禄" || item.actionLabel === "领取";
			const priority = item.status === "IN_PROGRESS" ? 3 : shortcut ? 0 : tab.tabKey === "activity" || tab.tabKey === "guild" ? 1 : 2;
			const previous = commands.get(item.command);
			if (previous) {
				if (!previous.lines.includes(line)) previous.lines.push(line);
				previous.priority = Math.min(previous.priority, priority);
				previous.actions.push(...item.options ?? []);
				continue;
			}
			const row = {
				lines: [line],
				actions: [{
					label: item.actionLabel ?? item.label,
					command: item.command
				}, ...item.options ?? []],
				priority
			};
			commands.set(item.command, row);
			rows.push(row);
		}
	}
	if (reserveDaily) rows.unshift({
		lines: [...daily],
		actions: [routine],
		priority: 0
	});
	rows.sort((a, b) => a.priority - b.priority);
	const seen = new Set(commands.keys());
	for (const row of rows) row.actions = row.actions.filter(({ command }, index) => {
		if (index === 0) return true;
		if (seen.has(command) || partOfRoutine(command)) return false;
		seen.add(command);
		return true;
	});
	const pending = receipt && reserveDaily ? 1 : 0;
	const pages = pending && rows.slice(1).reduce((n, row) => n + row.actions.length, 0) <= 7 ? [rows] : paginate(rows);
	const total = pages.length;
	const current = Math.min(total, Number.isSafeInteger(page) && page > 0 ? page : 1);
	const shortcuts = rows.filter((row) => row.priority === 0).length - pending;
	const choices = rows.filter((row) => row.priority === 1 || row.priority === 2).length;
	const summary = [
		...receipt ? ["剩余待办"] : [],
		...receipt && daily.size ? ["仍待核对：" + [...daily].join("、")] : [],
		`快捷办理 ${shortcuts} 项 · 自选 ${choices} 项 · 进度 ${rows.length - shortcuts - choices - pending + progress.size} 项`,
		...receipt && total > 1 ? ["后续页：" + pages.slice(1).flat().map((row) => row.lines[0].split(" · ")[0]).join("、")] : [],
		...issues.size ? [`未查到：${[...issues].join("、")}，请刷新核对`] : [],
		...totals.length ? [totals.join(" · ")] : [],
		...progress,
		...unavailable
	];
	return buildBubble({
		...frame,
		bar: [{
			label: "返回主页",
			command: "/我"
		}],
		title: receipt ? "一键日常" : "今日待办 · 含周常",
		sections: [
			...receipt ?? [],
			{
				plain: true,
				lines: summary
			},
			...pages[current - 1].slice(pending).map(({ lines, actions }) => ({
				lines,
				actions
			})),
			...!rows.length && !issues.size && !daily.size ? [{ lines: ["本次查询没有可操作的待办。"] }] : []
		],
		nav: total > 1 ? {
			current,
			total,
			count: rows.length,
			command: "/任务面板 待办 {page}",
			autoEnter: false
		} : void 0,
		footer: [{
			label: "刷新待办",
			command: current === 1 ? errands.command : `${errands.command} ${current}`
		}, category]
	});
}

//#endregion
export { errands, errandsBubble };