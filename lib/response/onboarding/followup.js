import { trackAction } from "../../analytics/index.js";
import { isPrivateEvent } from "../../utils/privateEvent.js";
import { FormatGui } from "../../utils/messageHelper.js";
import { section } from "../presentation/sections.js";
import "../presentation/index.js";
import { createOnboardingMenu, menuPageFallback } from "./menu-pages.js";
import { onboardingDisplayLines, onboardingFooter } from "./policy.js";
import { lessonFlow } from "./telemetry.js";
import { guideText } from "./aiNarration.js";
import { appendOnboardingBranchMenu, appendOnboardingEntries } from "./branchMenu.js";
import { hasBoundReturnChoices, onboardingKeyboard } from "./keyboard.js";
import { listenOnboarding, sendTeachingMessage } from "./context.js";
import { Format, markdownToPlainText } from "alemonjs";
import { randomUUID } from "node:crypto";

//#region src/response/onboarding/followup.ts
const deliveredMenus = /* @__PURE__ */ new Map();
const sendingMenus = /* @__PURE__ */ new Set();
const reminderWindow = 18e5;
function menuKey(event, followup) {
	const view = followup.onboarding;
	if (!view?.branchMenu || view.phase !== "milestone.soul-path" || followup.onboardingPending || !event.BotId || !event.UserId) return;
	return JSON.stringify([
		event.Platform,
		event.BotId,
		event.UserId,
		event.uid,
		view.phase,
		view.version
	]);
}
async function sendOnboardingFollowup(event, followup, title, receipt, afterDelivery) {
	const key = menuKey(event, followup);
	if (!key) return renderFollowup(event, followup, title, receipt, afterDelivery);
	if (sendingMenus.has(key) || (deliveredMenus.get(key) ?? 0) > Date.now()) {
		if (event.uid) trackAction(event.uid, "onboarding_reminder_suppressed", "教学/milestone.soul-path", "success", followup.onboarding.version, {
			...lessonFlow,
			source: "followup",
			reason: sendingMenus.has(key) ? "sending" : "recent"
		});
		return false;
	}
	sendingMenus.add(key);
	try {
		return await renderFollowup(event, followup, title, receipt, afterDelivery, () => {
			if (deliveredMenus.size >= 2e3) deliveredMenus.delete(deliveredMenus.keys().next().value);
			deliveredMenus.set(key, Date.now() + reminderWindow);
		});
	} finally {
		sendingMenus.delete(key);
	}
}
async function renderFollowup(event, followup, title, receipt, afterDelivery, onRendered) {
	const receiptId = randomUUID();
	const directory = followup.onboarding?.branchMenu ? createOnboardingMenu(followup.onboarding, event) : void 0;
	const view = directory?.view ?? followup.onboarding;
	if (!view && !followup.onboardingPending) return false;
	const pending = followup.onboardingPending === true || !view;
	const lines = pending ? [
		"本次操作的结算回执见上方。",
		"下一步指引暂时无法读取。",
		"可核对当前进度。"
	] : [...view.feedback.flatMap((line) => line.split("\n")), ...view.branchMenu ? [] : onboardingDisplayLines(view)];
	const buttons = pending ? [[{
		label: "核对当前进度 · /继续引导",
		command: "/继续引导"
	}], [{
		label: "任务面板 · /任务面板",
		command: "/任务面板"
	}]] : onboardingFooter(view);
	const md = Format.createMarkdown().addBlockquote(receipt).addNewline();
	if (lines.length) md.addBlockquote(section({ lines: await Promise.all(lines.map(guideText)) }));
	if (!pending && view.branchMenu) appendOnboardingBranchMenu(md, view.branchMenu);
	if (!pending) appendOnboardingEntries(md, view.entries);
	const active = !pending && (view.status === "active" || view.status === "soft");
	if (active) listenOnboarding(view, event.uid, receiptId);
	const native = !pending && !view.branchMenu && event.Platform === "qq-bot" && (active || hasBoundReturnChoices(view));
	const bubble = FormatGui({
		isPrivate: isPrivateEvent(event),
		bid: event.UserId,
		title,
		content: md,
		nav: directory?.nav,
		footer: native ? void 0 : buttons,
		bar: false
	});
	if (native) bubble.format.addButtonGroup(onboardingKeyboard(buttons, view));
	await sendTeachingMessage(event, bubble, [
		title,
		markdownToPlainText(receipt.value.value),
		...lines,
		...!pending && view.branchMenu ? [...view.branchMenu.lines, ...view.branchMenu.items.map((item) => `${item.name}：${item.description} · ${item.command}`)] : [],
		...!pending ? (view.entries ?? []).map((entry) => `${entry.label} · ${entry.command}`) : [],
		...menuPageFallback(directory),
		"可选指令：",
		...buttons.flat().map((button) => button.label.includes(button.command) ? button.label : `${button.label} · ${button.command}`)
	], afterDelivery, pending ? "pending" : view.phase, void 0, pending ? void 0 : view, receiptId, "followup", onRendered);
	return true;
}

//#endregion
export { sendOnboardingFollowup };