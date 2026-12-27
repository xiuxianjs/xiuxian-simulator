import { FormatGui, addOptions, createQuoteMarkdown } from "../utils/messageHelper.js";
import { confirmBubble } from "./presentation/presets.js";
import { activeFeatureText, mentionsRetiredFeature } from "./retiredFeatures.js";
import "./presentation/index.js";
import { useMessage as useMessage$1 } from "../utils/useMessage.js";
import { appendTreasureEffects } from "./treasureEffects.js";
import { Format } from "alemonjs";

//#region src/response/middlewareReply.ts
function presentMiddlewareReply(reply, preserveReason = false) {
	const presentText = preserveReason ? (value) => value.replaceAll("活动充值相关信息", "充值相关信息") : activeFeatureText;
	const keepButton = (button) => !mentionsRetiredFeature(button.command) && !mentionsRetiredFeature(button.label);
	return {
		...reply,
		title: activeFeatureText(reply.title),
		heading: activeFeatureText(reply.heading),
		text: presentText(reply.text),
		...reply.quote === void 0 ? {} : { quote: presentText(reply.quote) },
		...reply.rawLines === void 0 ? {} : { rawLines: reply.rawLines.map(presentText).filter(Boolean) },
		...reply.blocks === void 0 ? {} : { blocks: reply.blocks.map((block) => ({
			...block,
			text: presentText(block.text),
			...block.inlineButtons === void 0 ? {} : { inlineButtons: block.inlineButtons.filter(keepButton) },
			...block.rows === void 0 ? {} : { rows: block.rows.map((row) => ({
				...row,
				text: presentText(row.text),
				inlineButtons: row.inlineButtons?.filter(keepButton)
			})) }
		})).filter((block) => block.text) },
		buttons: reply.buttons.filter(keepButton),
		advice: reply.advice.filter((item) => !mentionsRetiredFeature(item.command) && !mentionsRetiredFeature(item.description))
	};
}
function appendMiddlewareAdvice(md, advice = [], autoEnter) {
	for (const tip of advice) md.addNewline().addBlockquote(createQuoteMarkdown([tip.description], [{
		label: tip.command.replace(/^\//, ""),
		command: tip.command,
		autoEnter
	}]));
}
function appendMiddlewareBlocks(md, blocks = [], resolveLink) {
	for (const block of blocks) if (block.quoted && block.rows?.length) {
		const quote = Format.createMarkdown();
		block.rows.forEach((row, index) => {
			if (index > 0) quote.addNewline();
			if (row.bold) quote.addBold(row.text);
			else if (row.text) quote.addText(row.text);
			if (row.inlineButtons?.length) addOptions(quote, row.inlineButtons, resolveLink, false);
		});
		md.addBlockquote(quote);
	} else if (block.quoted) md.addBlockquote(createQuoteMarkdown(block.text.split("\n"), block.inlineButtons ?? [], resolveLink));
	else {
		md.addText(block.text);
		if (block.inlineButtons?.length) addOptions(md, block.inlineButtons, resolveLink);
		else md.addNewline();
	}
}
async function sendMiddlewareReply(event, reply, useDefaultBar = false, preserveReason = false, resolveLink, header, renderTreasureEffects = appendTreasureEffects) {
	reply = presentMiddlewareReply(reply, preserveReason);
	const [message] = useMessage$1(event);
	if (reply.experienceOverflow) {
		const overflow = reply.experienceOverflow;
		await message.send(confirmBubble({
			isPrivate: event.isPrivate ?? event.name.startsWith("private."),
			bid: event.UserId,
			title: overflow.title,
			target: overflow.targetLines,
			costs: overflow.costLines ?? [],
			risks: overflow.riskLines,
			actions: overflow.actions,
			back: {
				label: overflow.backLabel ?? "返回",
				command: overflow.backCommand ?? "/我"
			}
		}));
		return;
	}
	const md = Format.createMarkdown();
	if (reply.rawLines) {
		reply.rawLines.forEach((line, index) => {
			if (index > 0) md.addNewline();
			md.addText(line);
		});
		renderTreasureEffects(md, reply.treasureEffects);
		await message.send({ format: Format.create().addMarkdown(md) });
		return;
	}
	if (reply.heading) {
		md.addBold(reply.heading);
		md.addNewline();
	}
	if (!reply.blocks?.length || reply.blocks.map((block) => block.text).join("") !== reply.text && reply.blocks.filter((block) => !block.quoted).map((block) => block.text).join("") !== reply.text) md.addText(reply.text);
	if (reply.quote) md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
	appendMiddlewareBlocks(md, reply.blocks, resolveLink);
	renderTreasureEffects(md, reply.treasureEffects);
	appendMiddlewareAdvice(md, reply.advice);
	const pageCommands = reply.nav ? /* @__PURE__ */ new Set([reply.nav.command.replace("{page}", String(reply.nav.current - 1)), reply.nav.command.replace("{page}", String(reply.nav.current + 1))]) : /* @__PURE__ */ new Set();
	const footer = reply.buttons.filter((button) => !pageCommands.has(button.command));
	await message.send(FormatGui({
		isPrivate: event.isPrivate ?? event.name.startsWith("private."),
		bid: event.UserId,
		title: reply.title,
		header,
		content: md,
		nav: reply.nav,
		...useDefaultBar === "keyboard" ? { keyboard: footer.map((button) => ({
			...button,
			autoEnter: true
		})) } : useDefaultBar === "footer" || useDefaultBar === "footer-only" ? {
			footer: footer.length ? footer : void 0,
			bar: useDefaultBar === "footer-only" ? false : void 0
		} : { bar: reply.buttons.length ? reply.buttons : useDefaultBar ? void 0 : false }
	}));
}

//#endregion
export { appendMiddlewareAdvice, appendMiddlewareBlocks, presentMiddlewareReply, sendMiddlewareReply };