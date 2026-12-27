import { getOfficialGroupButton } from "./appConfig.js";
import { commandText } from "./commandPrefix.js";
import { markPublicNavigation } from "./publicNavigation.js";
import { markdownButtonLabel } from "./buttonLabel.js";
import { takeSpringHint } from "./springHint.js";
import { compactButtonSpacing } from "./compactButtonSpacing.js";
import { isPrivateEvent } from "./privateEvent.js";
import { Format, getCurrentEvent } from "alemonjs";

//#region src/utils/messageHelper.ts
/** 消息发送辅助工具：统一处理文本、分页和按钮。 */
/**
* 仅限qq-bot使用
* @param md
* @param buttons
*/
const addOptions = (md, buttons, resolveLink, endLine = true) => {
	for (const btn of buttons) {
		md.addText(" ");
		const link = resolveLink?.(btn.command);
		if (link) {
			md.addLink(markdownButtonLabel(btn.label), link);
			continue;
		}
		md.addButton(markdownButtonLabel(`${btn.label}`), {
			data: commandText(btn.command),
			...btn.autoEnter === void 0 ? {} : { autoEnter: btn.autoEnter }
		});
	}
	if (endLine) md.addNewline();
	return md;
};
/**
* 创建完整引用块的内部 Markdown。
* 同一对象的多行信息与局部操作必须写入该对象的同一个引用块。
*/
const createQuoteMarkdown = (lines, buttons = [], resolveLink) => {
	const quoteMd = Format.createMarkdown();
	lines.forEach((line, index) => {
		if (index > 0) quoteMd.addNewline();
		quoteMd.addText(line);
	});
	if (buttons.length > 0) addOptions(quoteMd, buttons, resolveLink);
	return quoteMd;
};
/**
* 创建进度
* @param params
* @returns
*/
const createProgress = (params) => {
	const { currentIndex, meridians } = params;
	const current = meridians[currentIndex];
	const progressRatio = current.requiredProgress > 0 ? current.progress / current.requiredProgress : 0;
	const progressBar = Math.max(0, Math.min(10, Math.floor(progressRatio * 10)));
	return `${"▓".repeat(progressBar) + "░".repeat(10 - progressBar)} ${Math.max(0, Math.min(100, Math.floor(progressRatio * 100)))}%`;
};
/** 更多与个人中心共用同一行社群链接，避免重复追加全局群聊入口。 */
function communityKeyboard() {
	const { url } = getOfficialGroupButton();
	const keyboard = [];
	if (url) keyboard.push({
		label: "加入群聊",
		command: url,
		type: "link"
	});
	keyboard.push({
		label: "加入频道",
		command: "https://pd.qq.com/s/b5peky32q",
		type: "link"
	});
	return {
		includePinnedGroup: false,
		keyboard
	};
}
const isFooterRows = (footer) => {
	return Array.isArray(footer) && footer.length > 0 && Array.isArray(footer[0]);
};
const normalizeFooterRows = (footer) => {
	if (isFooterRows(footer)) return footer.filter((row) => row && row.length > 0);
	return footer.length > 0 ? [footer] : [];
};
/** Shared page state for native Markdown and conversational input renderers. */
const guiNavigation = (nav) => ({
	text: `${nav.total === void 0 ? `第${nav.current}页` : `第${nav.current}/${nav.total}页`}${nav.count !== void 0 ? ` · 共${nav.count}条` : ""}`,
	actions: [...nav.current > 1 ? [{
		label: "上一页",
		command: commandText(nav.command.replace("{page}", String(nav.current - 1)))
	}] : [], ...(nav.total === void 0 ? nav.hasNext === true : nav.current < nav.total) ? [{
		label: "下一页",
		command: commandText(nav.command.replace("{page}", String(nav.current + 1)))
	}] : []]
});
/**
* qq-bot 风格说明
┌─────────────────────────────────┐
│ 宗门成员列表                      │
│ 【1】张三 -筑基期 [查看][踢出]     │
│  >贡献:1234    │
│ 【2】张三 -筑基期 [查看][踢出]     │
│  >贡献:1234    │
│ 【3】张三 -筑基期 [查看][踢出]     │
│  >贡献:1234    │
│ 第1/3页，共12条 [上一页] [下一页] │
├─────────────────────────────────┤
│ [1][2][3][4][5][6]              │ footer，某bar主题下的其他功能
├─────────────────────────────────┤
│ [我][战][本][动][店][包]          │ bar 每个消息固定的操作。
└─────────────────────────────────┘
*/
/**
* 新Format构建器gui
* 语意和阅读行更好
* 能使用 md.addButton 来添加按钮，按钮和文本可以混排
* @param params
* @returns
*/
const FormatGui = (params) => {
	const format = Format.create();
	const { isPrivate, bid, mention = true, title, header, content, nav, cursorNav, footer, keyboard, bar } = params;
	const bottomBar = bar === false ? [] : bar ?? [
		{
			label: "我",
			command: "我"
		},
		{
			label: "战",
			command: "属性面板"
		},
		{
			label: "本",
			command: "查看主线"
		},
		{
			label: "动",
			command: "我的活动"
		},
		{
			label: "店",
			command: "商店"
		}
	];
	const homeCommand = commandText("我");
	const barHasHome = bottomBar.slice(0, 5).some((button) => (!button.type || button.type === "command") && commandText(button.command ?? "") === homeCommand);
	const keepAction = (button) => !barHasHome || button.type !== void 0 && button.type !== "command" || !button.command || commandText(button.command) !== homeCommand;
	const actionRows = (rows) => rows ? normalizeFooterRows(rows).map((row) => row.filter(keepAction)).filter((row) => row.length > 0) : [];
	const isBackLabel = (button) => button.label.includes("返回");
	const requestedHeader = (header ?? []).filter(keepAction);
	const backButtons = requestedHeader.filter(isBackLabel);
	const headerButtons = requestedHeader.filter((button) => !isBackLabel(button));
	const footerRows = actionRows(footer);
	if (backButtons.length > 0) {
		const existingCommands = new Set(footerRows.flat().map((button) => button.command).filter(Boolean));
		const pendingBack = backButtons.filter((button) => !button.command || !existingCommands.has(button.command));
		if (pendingBack.length > 0) {
			if (footerRows.length > 0) footerRows[0] = [...pendingBack, ...footerRows[0]];
			else footerRows.push(pendingBack);
		}
	}
	let md = Format.createMarkdown();
	if (!isPrivate && !isPrivateEvent(getCurrentEvent()) && bid && mention) {
		md.addMention(bid);
		md.addNewline();
	}
	const first = Array.isArray(content) ? content[0] : content?.value.value[0];
	const hasBanner = first?.type === "MD.image" || first?.type === "Image";
	if (title && !hasBanner) {
		md.addBold(title);
		md.addNewline();
	}
	if (headerButtons.length > 0) {
		md.addNewline();
		headerButtons.forEach((btn, index) => {
			if (index > 0) md.addText(" ");
			if (!btn.command) md.addText(btn.selected ? markdownButtonLabel(btn.label, true) : btn.label);
			else md.addButton(markdownButtonLabel(btn.label, btn.selected), {
				data: commandText(btn.command),
				...btn.autoEnter === void 0 ? {} : { autoEnter: btn.autoEnter }
			});
		});
		md.addNewline();
	}
	if (Array.isArray(content)) {
		if (md.value.value.length > 0) format.addMarkdown(md);
		format.value.push(...content);
		md = Format.createMarkdown();
	} else if (content) md.absorb(content);
	const hint = takeSpringHint(getCurrentEvent());
	if (hint) {
		md.addNewline();
		md.addText(hint + " ");
		const koi = hint.includes("收竿礼");
		md.addButton(markdownButtonLabel(koi ? "锦鲤来信" : "九灯"), { data: commandText(koi ? "新春 锦鲤" : "新春 九灯") });
	}
	if (nav) {
		md.addNewline();
		const navigation = guiNavigation(nav);
		md.addText(navigation.text + " ");
		for (const button of navigation.actions) {
			if (nav.current > 1) md.addText(" ");
			md.addButton(markdownButtonLabel(button.label), {
				data: commandText(button.command),
				...nav.autoEnter === void 0 ? {} : { autoEnter: nav.autoEnter }
			});
		}
		md.addNewline();
	} else if (cursorNav) md.addNewline().addButton(markdownButtonLabel("下一批"), {
		data: commandText(cursorNav.nextCommand),
		...cursorNav.autoEnter === void 0 ? {} : { autoEnter: cursorNav.autoEnter }
	}).addNewline();
	if (footerRows.length > 0) {
		footerRows.forEach((row) => {
			if (row.length === 0) return;
			md.addNewline();
			row.forEach((btn, index) => {
				if (index > 0) md.addText(" ");
				if (!btn.command?.trim()) md.addText(btn.selected ? markdownButtonLabel(btn.label, true) : btn.label);
				else md.addButton(markdownButtonLabel(btn.label, btn.selected), {
					data: commandText(btn.command),
					...btn.autoEnter === void 0 ? {} : { autoEnter: btn.autoEnter }
				});
			});
		});
		md.addNewline();
	}
	const bt = Format.createButtonGroup();
	const keyboardRows = actionRows(keyboard);
	keyboardRows.forEach((row) => {
		bt.addRow();
		row.forEach((btn) => {
			bt.addButton(btn.label, (btn.type ?? "command") === "command" ? commandText(btn.command ?? "") : btn.command ?? "", {
				type: btn.type ?? "command",
				...btn.autoEnter === void 0 ? {} : { autoEnter: btn.autoEnter }
			});
		});
	});
	if (bottomBar.length > 0) {
		bt.addRow();
		bottomBar.slice(0, 5).forEach((btn) => {
			if (btn.type && btn.type !== "command") bt.addButton(markdownButtonLabel(btn.label), btn.command ?? "", { type: btn.type });
			else bt.addButton(btn.label, commandText(btn.command ?? ""), btn.autoEnter === void 0 ? void 0 : { autoEnter: btn.autoEnter });
		});
		if (bar === void 0 && params.includePinnedGroup !== false) {
			const { pinned, url } = getOfficialGroupButton();
			if (pinned && url) bt.addRow().addButton("点击加入群聊", url, { type: "link" });
		}
	}
	if (md.value.value.length > 0) format.addMarkdown(md);
	if (keyboardRows.length > 0 || bottomBar.length > 0) format.addButtonGroup(bt);
	const compact = compactButtonSpacing(format);
	if (bar === void 0) {
		const group = compact.value.at(-1);
		const shortcuts = group?.type === "BT.group" && group.value[keyboardRows.length];
		if (shortcuts) markPublicNavigation(shortcuts);
	}
	return { format: compact };
};

//#endregion
export { FormatGui, addOptions, communityKeyboard, createProgress, createQuoteMarkdown, guiNavigation, normalizeFooterRows };