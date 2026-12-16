import { markdownButtonLabel } from "../../utils/buttonLabel.js";
import { isPrivateEvent } from "../../utils/privateEvent.js";
import { FormatGui } from "../../utils/messageHelper.js";
import { fishingBaits, fishingChums, validFishingEventID } from "../../api/bot/fishing.js";
import { renderSubTabs } from "../storage/newBag/tabs.js";
import { backToRankings } from "../leaderboard/view.js";
import { Format } from "alemonjs";

//#region src/response/fishing/view.ts
const manual = (actions) => actions.map((action) => ({
	...action,
	autoEnter: false
}));
const parentCommands = /* @__PURE__ */ new Map([
	["start", "/垂钓"],
	["gear", "/垂钓"],
	["history", "/垂钓"],
	["help", "/垂钓"],
	["operation", "/垂钓"],
	["catalog", "/储物袋 渔获"]
]);
const footerRows = (data, actions) => {
	if (data.view === "contest-ranking") {
		const links = actions.filter((action) => !action.label.startsWith("返回"));
		const returns = actions.filter((action) => action.label.startsWith("返回"));
		return [
			manual(links.slice(0, 3)),
			manual(links.slice(3)),
			manual([...returns, backToRankings])
		].filter((row) => row.length > 0);
	}
	if (data.view === "overview" && data.status !== "home-compact") return [actions.slice(0, 3), actions.slice(3)].filter((row) => row.length > 0).map(manual);
	const width = data.view.startsWith("contest") ? 3 : 4;
	return actions.length > width ? [manual(actions.slice(0, width)), manual(actions.slice(width))] : manual(actions);
};
/** Text facts and asset choices stay authoritative on the service. */
function fishingBubble(data, event, confirmationCommand) {
	const md = Format.createMarkdown();
	const itemViews = /* @__PURE__ */ new Set([
		"packages",
		"chum",
		"gear",
		"tools",
		"materials",
		"catalog",
		"species",
		"bag-materials",
		"instances",
		"blessing",
		"fish",
		"sell-realm",
		"market-fish-species",
		"market-fish-instances"
	]);
	const emphasisNames = [...new Set(data.emphasisNames ?? [])].filter(Boolean).sort((a, b) => b.length - a.length);
	const text = (target, value) => {
		if (!emphasisNames.length || !value.length) {
			target.addText(value);
			return;
		}
		let cursor = 0;
		while (cursor < value.length) {
			let next = value.length;
			let name = "";
			for (const candidate of emphasisNames) {
				const index = value.indexOf(candidate, cursor);
				if (index >= 0 && index < next) {
					next = index;
					name = candidate;
				}
			}
			if (!name) {
				target.addText(value.slice(cursor));
				return;
			}
			if (next > cursor) target.addText(value.slice(cursor, next));
			target.addBold(name);
			cursor = next + name.length;
		}
	};
	const buttons = (target, actions, selectedSKU) => {
		actions.forEach((action) => {
			target.addText(" ");
			const selected = Boolean(selectedSKU && action.command.trim().split(/\s+/).at(-1) === selectedSKU);
			target.addButton(markdownButtonLabel(action.label, selected), {
				data: action.command,
				autoEnter: false
			});
		});
	};
	const assetRows = (section) => {
		const anchors = {
			升级: "水域：",
			换竿: "钓竿：",
			换饵: "鱼饵：",
			打窝: "窝料：",
			当前概率: "每竿用时："
		};
		const used = /* @__PURE__ */ new Set();
		const rows = /* @__PURE__ */ new Map();
		for (const action of section.actions) {
			const prefix = anchors[action.label];
			if (!prefix) continue;
			const row = section.lines.findIndex((line, index) => !used.has(index) && line.startsWith(prefix));
			if (row >= 0) {
				used.add(row);
				rows.set(row, [...rows.get(row) ?? [], action]);
			}
		}
		return rows;
	};
	const block = (section, options) => {
		const { inline = false, titleActions = false, terminal = false, number, actionOffset = 0, rowActions } = options;
		const quote = section.quote ?? options.quote;
		const target = Format.createMarkdown();
		const fallback = (target) => target.actions.slice(Math.max(0, target.lines.length - actionOffset));
		const recordView = [
			"history",
			"cast",
			"pending"
		].includes(data.view);
		const showID = ![
			"gear",
			"history",
			"cast",
			"species",
			"catalog",
			"instances",
			"market-fish-species"
		].includes(data.view) && !(data.view === "pending" && section.id.startsWith("fc_"));
		const title = [
			section.title,
			showID && section.id ? `#${section.id}` : "",
			section.suffix
		].filter(Boolean).join(" ");
		const objectList = itemViews.has(data.view) && !(data.view === "blessing" && data.status === "overview");
		const itemTitle = quote && Boolean(section.title) && !data.confirmationRef && (objectList || data.view === "contest-ranking" || data.view === "probabilities" && [
			"渔获与杂获",
			"鱼的境界",
			"鱼的稀有度"
		].includes(section.title) || Boolean(section.id) && !recordView || Object.hasOwn(fishingBaits, section.title) || Object.hasOwn(fishingChums, section.title));
		if (title) {
			if (number !== void 0) target.addBold(`【${number}】${title}`);
			else if (itemTitle && data.view === "bag-materials") target.addBold(title);
			else if (itemTitle) {
				target.addBold(section.title);
				if (showID && section.id) target.addText(` #${section.id}`);
				if (section.suffix) target.addText(` ${section.suffix}`);
			} else text(target, title);
			if (titleActions) buttons(target, section.actions);
			if (section.lines.length) target.addNewline();
		}
		section.lines.forEach((line, index) => {
			if (index) target.addNewline();
			if (data.view === "probabilities" && line.startsWith("当前钓力：")) target.addBold(line);
			else text(target, line);
			const rowAction = rowActions?.get(index);
			const inlineAction = inline && !rowActions ? section.actions[index - actionOffset] : void 0;
			if (inlineAction) buttons(target, [inlineAction]);
			else if (rowAction) buttons(target, [rowAction[0]]);
		});
		const placed = new Set([...rowActions?.values() ?? []].flat());
		const rest = (placed.size ? section.actions : titleActions ? [] : inline ? fallback(section) : section.actions).filter((action) => !placed.has(action));
		if (rest.length) {
			if (title || section.lines.length) target.addNewline();
			buttons(target, rest);
		}
		if (quote) md.addBlockquote(target);
		else md.absorb(target);
		if (!quote && !terminal) {
			md.addNewline();
			if (section.lines.length) md.addNewline();
		}
	};
	let footer = data.footer;
	let overviewHeader;
	const encounter = data.view === "overview" ? data.sections.find((section) => section.title === "上古龙鲤") : void 0;
	const sections = encounter ? data.sections.filter((section) => section !== encounter) : data.sections;
	if (data.view === "overview") {
		const encounterPrefix = "/垂钓 奇遇 ";
		const entry = encounter?.actions.find(({ command }) => command.startsWith(encounterPrefix) && validFishingEventID(command.slice(7)));
		overviewHeader = entry ? [{
			...entry,
			label: "垂钓奇遇"
		}] : void 0;
		footer = footer.filter((action) => action.label !== "垂钓奇遇");
	} else if (data.view === "contest") footer = [...footer, {
		label: "返回活动",
		command: "/我的活动"
	}];
	if (data.view === "overview" && data.status === "home-unified") {
		sections.filter((section) => section.title !== "操作").forEach((section) => block(section, {
			quote: true,
			inline: true,
			rowActions: assetRows(section)
		}));
		sections.filter((section) => section.title === "操作").forEach((section) => {
			md.addText(section.title).addNewline();
			const controls = Format.createMarkdown();
			const firstRowCount = [
				"3小时",
				"6",
				"12"
			].every((label, index) => section.actions[index + 1]?.label === label) ? 4 : 1;
			buttons(controls, section.actions.slice(0, firstRowCount));
			for (const action of section.actions.slice(firstRowCount)) {
				controls.addNewline();
				buttons(controls, [action]);
			}
			md.addBlockquote(controls).addNewline();
		});
	} else if (data.view === "overview" && data.status === "home-compact") sections.forEach((section) => block(section, { quote: true }));
	else if (data.view === "start" && data.status === "config-compact") sections.forEach((section) => block(section, {
		quote: true,
		inline: section.lines.length >= section.actions.length
	}));
	else if (data.view === "overview" && sections.length === 4) sections.forEach((section, index) => {
		if (index === sections.length - 1) {
			section.lines.forEach((line) => {
				md.addBold(line).addNewline();
			});
			section.actions.forEach((action) => {
				buttons(md, [action]);
				md.addNewline();
			});
		} else block(section, {
			quote: index !== 0,
			inline: index <= 2
		});
	});
	else if (data.view === "rod-upgrade-preview" && data.sections.length === 3) data.sections.forEach((section, index) => block(section, {
		quote: index === 1,
		terminal: index === 2
	}));
	else if ([
		"history",
		"species",
		"bag-materials",
		"market-fish-species",
		"market-fish-instances"
	].includes(data.view) && data.navRows?.length) {
		for (const row of data.navRows) renderSubTabs(md, row, data.status);
		md.addNewline();
		data.sections.forEach((section) => block(section, { quote: Boolean(section.title || section.id) }));
	} else if (data.view === "blessing") {
		const intro = data.navRows?.length && !data.sections[0]?.title && !data.sections[0]?.id ? data.sections[0] : void 0;
		if (intro) block(intro, { quote: false });
		for (const row of data.navRows ?? []) {
			buttons(md, row);
			md.addNewline();
		}
		if (data.navRows?.length) md.addNewline();
		data.sections.slice(intro ? 1 : 0).forEach((section) => block(section, {
			quote: Boolean(section.title),
			titleActions: Boolean(section.title)
		}));
	} else if (data.view === "packages") {
		for (const row of data.navRows ?? []) {
			buttons(md, row, data.status);
			md.addNewline();
		}
		if (data.navRows?.length) md.addNewline();
		data.sections.forEach((section) => block(section, { quote: Boolean(section.title || section.id) }));
	} else if ([
		"boss",
		"boss-drops",
		"boss-battle",
		"boss-rewards",
		"contest",
		"contest-species",
		"contest-ranking",
		"contest-rewards",
		"contest-history"
	].includes(data.view)) {
		const intro = data.navRows?.length && !data.sections[0]?.title && !data.sections[0]?.id ? data.sections[0] : void 0;
		if (intro) block(intro, { quote: false });
		for (const row of data.navRows ?? []) {
			buttons(md, row);
			md.addNewline();
		}
		if (data.navRows?.length) md.addNewline();
		data.sections.slice(intro ? 1 : 0).forEach((section) => {
			const ranked = data.view === "contest-ranking" ? /^第(\d+)名 · (.+)$/u.exec(section.title) : null;
			if (ranked) block({
				...section,
				title: ranked[2],
				lines: [`排名：第 ${ranked[1]} 名`, ...section.lines]
			}, { quote: true });
			else block(section, { quote: Boolean(section.title || section.id) });
		});
	} else if (data.view === "net-receipt") {
		const result = Format.createMarkdown();
		data.sections.forEach((section, index) => {
			if (index) result.addNewline();
			if (section.title) {
				if (section.title === "待入袋") result.addText(section.title);
				else result.addBold(section.title);
				if (section.lines.length) result.addText(" · ");
			}
			text(result, section.lines.join(" "));
			buttons(result, section.actions);
		});
		md.addBlockquote(result);
	} else if (data.view === "shop-purchase-preview" || data.view === "shop-purchase-receipt") data.sections.forEach((section) => block(section, { quote: false }));
	else if (data.view === "shop") {
		const modeActions = data.navRows?.flat().filter((action) => ["转为出售", "转为购买"].includes(action.label)) ?? [];
		const buying = modeActions.some((action) => action.label === "转为出售");
		const balance = data.sections[0];
		const sellCatch = {
			label: "出售渔获",
			command: "/储物袋 渔获"
		};
		const inlineSale = buying && Boolean(balance?.lines.length);
		if (balance) block(inlineSale ? {
			...balance,
			actions: [sellCatch, ...balance.actions]
		} : balance, {
			quote: inlineSale,
			inline: inlineSale
		});
		if (!inlineSale && modeActions.length) {
			buttons(md, buying ? [sellCatch] : modeActions);
			md.addNewline().addNewline();
		}
		const tabs = footer.filter((action) => [
			"灵鳞钱",
			"灵石",
			"灵晶",
			"道晶"
		].includes(action.label));
		const categories = [
			"饵料",
			"窝料",
			"钓具",
			"渔具",
			"素材",
			"货币兑换",
			"鱼类"
		];
		const serverCategories = data.navRows?.flat().filter((action) => categories.includes(action.label)) ?? [];
		buttons(md, serverCategories.length ? serverCategories : categories.slice(0, 5).map((label, index) => ({
			label,
			command: `/垂钓 渔市 ${[
				"bait",
				"chum",
				"rod",
				"net",
				"material"
			][index]} 1`
		})));
		md.addNewline().addNewline();
		data.sections.slice(1).forEach((section, index) => block(section, {
			quote: true,
			number: buying ? index + 1 : void 0
		}));
		footer = footer.filter((action) => !tabs.includes(action));
	} else data.sections.forEach((section) => block(section, { quote: Boolean(section.title || section.id || data.confirmationRef) }));
	if (data.confirmationRef) {
		const command = confirmationCommand ?? `/垂钓 确认 ${data.confirmationRef}`;
		const confirm = footer.find((action) => action.command === command) ?? {
			label: "确认",
			command
		};
		const cancel = footer.find((action) => action.label.includes("取消")) ?? {
			label: "取消",
			command: "/垂钓"
		};
		const adjust = footer.find((action) => action.label === "调整范围" && action.command === "/出售 渔获" || action.label === "更换水域" && action.command === "/垂钓 渔具 水域");
		footer = adjust ? [
			confirm,
			adjust,
			cancel
		] : [confirm, cancel];
		if (data.view !== "rod-upgrade-preview" && !data.sections.some((section) => section.lines.some((line) => /5分钟|有效期|有效.*分钟/.test(line)))) md.addText("预览有效5分钟，确认后按本次原预览结算。").addNewline();
	}
	const parent = parentCommands.get(data.view);
	if (parent && !footer.some((action) => action.label.includes("返回") || action.label.includes("取消"))) {
		const parentIndex = footer.findIndex((action) => action.command === parent || data.view === "catalog" && /^\/(?:垂钓 )?渔获(?: 1)?$/.test(action.command));
		const back = {
			label: "返回",
			command: parent
		};
		footer = parentIndex < 0 ? [...footer, back] : footer.map((action, index) => index === parentIndex ? back : action);
	}
	const bagParent = data.view === "bag-materials" ? "/储物袋 渔获" : void 0;
	return FormatGui({
		bid: event.UserId,
		isPrivate: isPrivateEvent(event),
		title: data.title,
		header: overviewHeader ? manual(overviewHeader) : bagParent ? manual([{
			label: "返回",
			command: bagParent
		}]) : void 0,
		content: md,
		nav: data.nav ? {
			current: data.nav.page,
			total: data.nav.totalPages,
			count: data.nav.total,
			command: data.nav.command,
			autoEnter: false
		} : void 0,
		footer: footerRows(data, footer)
	});
}

//#endregion
export { fishingBubble };