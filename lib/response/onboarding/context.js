import { trackAction } from "../../analytics/index.js";
import { getCommandPrefix, internalCommandText } from "../../utils/commandPrefix.js";
import { isPrivateEvent } from "../../utils/privateEvent.js";
import { FormatGui, createQuoteMarkdown } from "../../utils/messageHelper.js";
import { section } from "../presentation/sections.js";
import { isGameEventEnabled } from "../../utils/eventPolicy.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { sendMiddlewareReply } from "../middlewareReply.js";
import { parseOnboarding } from "../../api/bot/onboarding.js";
import { createOnboardingMenu, menuPageFallback, menuPagePattern } from "./menu-pages.js";
import { requestRobotBusiness } from "../../api/bot/robot-business.js";
import { canonicalOnboardingCommand, isOnboardingAddressed, isOnboardingHelp, isOnboardingResolution, onboardingButtonVersion, onboardingChoices, onboardingDisplayLines, onboardingFooter } from "./policy.js";
import { guestStep, lessonFlow, lessonMenuChoice, lessonOffer, lessonResult, teachingButtons } from "./telemetry.js";
import trackFeature, { trackFeatureOutcome } from "../mwFeatureTrack.js";
import { guideText } from "./aiNarration.js";
import { appendOnboardingBranchMenu, appendOnboardingEntries } from "./branchMenu.js";
import { hasBoundReturnChoices, onboardingKeyboard } from "./keyboard.js";
import { Format, ResultCode, configureContext, createContext, logger } from "alemonjs";
import { randomUUID } from "node:crypto";

//#region src/response/onboarding/context.ts
const onboarding = createContext({
	name: "xiuxian-onboarding",
	events: [
		"message.create",
		"private.message.create",
		"interaction.create",
		"private.interaction.create"
	],
	scope: ["Platform", "UserId"],
	expiresIn: "30m",
	onError: "keep",
	initialState: (payload) => payload,
	handlers: { async listen(event, state, action) {
		const gameEvent = event;
		const text = String(gameEvent.MessageText ?? "");
		if (menuPagePattern.test(text)) {
			action.pass();
			return;
		}
		if (!isGameEventEnabled(gameEvent) || !isOnboardingAddressed(gameEvent, state.view)) {
			action.pass();
			return;
		}
		const command = canonicalOnboardingCommand(text, getCommandPrefix());
		const buttonVersion = onboardingButtonVersion(gameEvent, getCommandPrefix());
		if (command === "教学详情" && state.view.summary?.length && (buttonVersion === void 0 || buttonVersion === state.view.version)) {
			if (state.uid) {
				gameEvent.uid = state.uid;
				lessonMenuChoice(state.uid, state, "detail", "opened");
				trackAction(state.uid, "onboarding_detail", teachingCategory(state.view.phase), "success", state.view.version, {
					...lessonFlow,
					receiptId: state.receiptId,
					checkinAtMs: state.view.checkinAtMs,
					screen: state.view.screen
				});
			}
			await showOnboarding(gameEvent, {
				...state.view,
				summary: void 0
			}, void 0, void 0, "detail");
			return;
		}
		if (isOnboardingResolution(command, state.view) && buttonVersion === void 0) {
			action.close();
			action.pass();
			return;
		}
		if (command === "退出引导" && state.uid && (buttonVersion === void 0 || buttonVersion === state.view.version)) lessonMenuChoice(state.uid, state, "exit", "requested");
		if (command === "继续引导" || command === "退出引导" || isOnboardingHelp(command)) {
			action.pass();
			return;
		}
		if (state.view.phase.startsWith("milestone.") && buttonVersion === void 0 && state.view.entries?.some((entry) => canonicalOnboardingCommand(entry.command) === command && !canonicalOnboardingCommand(entry.command).startsWith("继续引导 "))) {
			action.close();
			action.pass();
			return;
		}
		const choice = onboardingChoices(state.view).find((button) => canonicalOnboardingCommand(button.command) === command);
		if (!choice && buttonVersion === void 0) {
			action.close();
			action.pass();
			return;
		}
		gameEvent.MessageText = internalCommandText(text);
		const startedAt = performance.now();
		let awaitingAction = false;
		try {
			if (choice && buttonVersion === void 0 && state.view.phase.startsWith("milestone.")) {
				const current = await requestRobotBusiness(gameEvent, "onboarding.view", {}, parseOnboarding);
				if (!current.success || current.branch !== "business") {
					for (const reply of current.middleware.replies) await sendMiddlewareReply(gameEvent, reply);
					return;
				}
				if (current.data.version !== state.view.version || current.data.phase !== state.view.phase || current.data.status !== state.view.status) {
					gameEvent.MessageText = text;
					action.close();
					action.pass();
					return;
				}
			}
			const execute = buttonVersion !== null && (choice !== void 0 || buttonVersion !== void 0);
			awaitingAction = execute;
			const result = await requestRobotBusiness(gameEvent, execute ? "onboarding.action" : "onboarding.view", execute ? {
				version: buttonVersion ?? state.view.version,
				command: choice?.command ?? internalCommandText(text).trim()
			} : {}, parseOnboarding);
			awaitingAction = false;
			const uid = result.middleware.identity.account.playerId;
			if (uid !== null) gameEvent.uid = uid;
			if (execute && uid !== null) {
				const receipt = result.success && result.branch === "business" ? result.data : void 0;
				trackAction(uid, "onboarding_button_action", teachingCategory(state.view.phase), receipt && ["success", "pending"].includes(receipt.outcome ?? "") ? "success" : "fail", buttonVersion ?? state.view.version, {
					...lessonFlow,
					receiptId: state.receiptId,
					checkinAtMs: receipt?.checkinAtMs ?? state.view.checkinAtMs,
					screen: state.view.screen,
					source: gameEvent.name.includes("interaction") ? "interaction" : "command",
					outcome: receipt?.outcome ?? "unknown",
					next: receipt?.screen,
					elapsedMs: Math.round(performance.now() - startedAt)
				});
				lessonResult(uid, command, receipt, buttonVersion ?? state.view.version, {
					...state,
					elapsedMs: Math.round(performance.now() - startedAt)
				});
				trackFeature(gameEvent, Boolean(receipt && (!receipt.outcome || ["success", "pending"].includes(receipt.outcome))), startedAt, uid);
			}
			if (!execute && uid !== null) trackAction(uid, "onboarding_blocked", teachingCategory(state.view.phase), "fail", state.view.version, {
				...lessonFlow,
				receiptId: state.receiptId,
				checkinAtMs: state.view.checkinAtMs,
				screen: state.view.screen
			});
			if (result.success && result.branch === "business") {
				if (!execute) result.data.feedback.push("请选择下方操作，或暂离引导后体验其他玩法。");
				await showOnboarding(gameEvent, result.data);
			} else for (const reply of result.middleware.replies) await sendMiddlewareReply(gameEvent, reply);
		} catch (error) {
			if (awaitingAction) {
				lessonResult(gameEvent.uid, command, void 0, buttonVersion ?? state.view.version, state);
				trackFeatureOutcome(gameEvent, false, startedAt);
			}
			await showOnboardingRecovery(gameEvent, error);
		} finally {
			gameEvent.MessageText = text;
		}
	} }
});
const onboardingContent = configureContext({ contexts: { onboarding } });
function listenOnboarding(view, uid, receiptId) {
	onboarding.listen({
		view,
		uid,
		receiptId
	});
}
function teachingDeliveryError(error) {
	if (typeof error === "string") return { message: error.slice(0, 300) };
	if (!error || typeof error !== "object") return {};
	const { code, message } = error;
	return {
		code: typeof code === "number" || typeof code === "string" ? code : void 0,
		message: typeof message === "string" ? message.slice(0, 300) : void 0
	};
}
function teachingCategory(phase) {
	return `教学/${/^[a-z0-9_.-]{1,60}$/.test(phase) ? phase : "unknown"}`;
}
async function sendTeachingMessage(event, bubble, lines, afterDelivery, phase = "unknown", identity, view, receiptId = randomUUID(), source = "direct", onRendered) {
	let buttons;
	const [message] = useMessage$1(event, "business", (format) => {
		buttons = teachingButtons(format.value, view, phase);
	});
	const deliveryContext = {
		platform: event.Platform,
		isPrivate: isPrivateEvent(event)
	};
	const report = (format, outcome) => {
		if (phase === "name" || phase === "gender") {
			guestStep(phase, format, outcome);
			return;
		}
		const record = (uid) => {
			if (!uid || !Number.isSafeInteger(uid) || uid < 1) {
				if (phase === "registration" || phase === "recovery") guestStep(phase, format, outcome);
				return;
			}
			const meta = {
				...lessonFlow,
				source: source === "detail" ? source : view?.resumeFrom ? "home" : source,
				resumeFrom: view?.resumeFrom,
				receiptId,
				checkinAtMs: view?.checkinAtMs,
				screen: view?.screen ?? phase,
				version: view?.version
			};
			if (format === "bubble") {
				if (view && source !== "detail") lessonOffer(uid, view, meta, outcome === "ok", buttons);
				trackAction(uid, "onboarding_screen", teachingCategory(phase), "success", view?.version ?? 0, meta);
				trackAction(uid, "onboarding_button_render", teachingCategory(phase), buttons && buttons.renderedActions === buttons.expectedActions && buttons.renderedEntries === buttons.expectedEntries ? "success" : "fail", buttons?.rendered ?? 0, {
					...meta,
					...buttons
				});
			}
			trackAction(uid, `onboarding_${format}_delivery`, teachingCategory(phase), outcome === "ok" ? "success" : "fail", 0, {
				...meta,
				outcome,
				status: view?.status,
				block: view?.blockReason,
				operation: view?.outcome,
				stars: view?.stars
			});
		};
		if (identity) identity.then(record).catch(() => void 0);
		else record(event.uid);
	};
	const delivered = async (payload, format) => {
		let receipts;
		try {
			receipts = await message.send(payload);
		} catch (error) {
			report(format, "exception");
			logger.warn("[onboarding] 消息发送异常", {
				...deliveryContext,
				format,
				error: teachingDeliveryError(error)
			});
			return false;
		}
		const failed = receipts.filter((receipt) => receipt.code !== ResultCode.Ok);
		if (receipts.length === 0 || failed.length > 0) {
			report(format, receipts.length ? "rejected" : "empty");
			logger.warn("[onboarding] 消息未确认送达", {
				...deliveryContext,
				format,
				receiptCount: receipts.length,
				failedReceipts: failed.map((receipt) => ({
					code: receipt.code,
					error: teachingDeliveryError(receipt.message)
				}))
			});
			return false;
		}
		report(format, "ok");
		if (format === "bubble" && buttons?.missingKinds.length === 0) onRendered?.();
		if (afterDelivery) try {
			await afterDelivery(receipts);
		} catch (error) {
			logger.warn("[onboarding] 消息送达后的处理异常", {
				...deliveryContext,
				format,
				error: teachingDeliveryError(error)
			});
		}
		return true;
	};
	if (await delivered(bubble, "bubble")) return;
	const text = ["按钮气泡未确认送达，以下为同一教学进度的文字版；可手动发送末尾指令。", ...lines].join("\n");
	if (!await delivered({ format: Format.create().addText(text) }, "text")) logger.warn("[onboarding] 按钮与文字消息均未确认送达；保留当前上下文，不重放教学操作。");
}
async function showOnboarding(event, view, introduction, page, source = "direct") {
	view = {
		...view,
		title: await guideText(view.title),
		lines: await Promise.all(view.lines.map(guideText)),
		summary: view.summary && await Promise.all(view.summary.map(guideText)),
		feedback: await Promise.all(view.feedback.map(guideText))
	};
	if (introduction) introduction = await guideText(introduction);
	const directory = view.branchMenu ? page ?? createOnboardingMenu(view, event) : void 0;
	if (directory) view = directory.view;
	const md = Format.createMarkdown();
	if (introduction) md.addBlockquote(createQuoteMarkdown(introduction.split("\n")));
	const feedback = view.summary?.length ? view.summary : view.feedback;
	if (feedback.length) md.addBlockquote(createQuoteMarkdown(feedback.flatMap((line) => line.split("\n"))));
	const displayLines = view.branchMenu ? [] : onboardingDisplayLines(view);
	if (displayLines.length) md.addBlockquote(section({
		lines: displayLines,
		actions: view.entries?.map((entry) => ({
			...entry,
			autoEnter: false
		}))
	}));
	if (view.branchMenu) appendOnboardingBranchMenu(md, view.branchMenu);
	if (!displayLines.length) appendOnboardingEntries(md, view.entries);
	const active = view.status === "active" || view.status === "soft";
	const buttons = onboardingFooter(view);
	const receiptId = randomUUID();
	if (active) listenOnboarding(view, event.uid, receiptId);
	else onboarding.cancel();
	const choices = buttons.flat().map((button) => button.label.includes(button.command) ? button.label : `${button.label} · ${button.command}`);
	const native = event.Platform === "qq-bot" && !view.branchMenu && (active || hasBoundReturnChoices(view));
	const bubble = FormatGui({
		isPrivate: isPrivateEvent(event),
		bid: event.UserId,
		title: view.title,
		content: md,
		nav: directory?.nav,
		footer: native ? void 0 : buttons,
		bar: false
	});
	if (native) bubble.format.addButtonGroup(onboardingKeyboard(buttons, view));
	await sendTeachingMessage(event, bubble, [
		view.title,
		...introduction ? [introduction] : [],
		...view.feedback,
		...view.branchMenu ? [...view.branchMenu.lines, ...view.branchMenu.items.map((item) => `${item.name}：${item.description} · ${item.command}`)] : onboardingDisplayLines(view),
		...(view.entries ?? []).map((entry) => `${entry.label} · ${entry.command}`),
		...menuPageFallback(directory),
		"可选指令：",
		...choices
	], void 0, view.phase, void 0, view, receiptId, source);
}
async function showOnboardingRecovery(event, error, introduction) {
	if (introduction) introduction = await guideText(introduction);
	const md = Format.createMarkdown();
	if (introduction) md.addBlockquote(createQuoteMarkdown(introduction.split("\n")));
	md.addText("先核对当前进度，避免重复操作。").addNewline();
	const reason = error instanceof Error ? error.message : "教学进度暂时无法确认，请稍后继续。";
	md.addText(reason);
	await sendTeachingMessage(event, FormatGui({
		isPrivate: isPrivateEvent(event),
		bid: event.UserId,
		title: "系统 · 操作暂未确认",
		content: md,
		footer: [[{
			label: "核对当前进度 · /继续引导",
			command: "/继续引导"
		}], [{
			label: "暂离教学 · /退出引导",
			command: "/退出引导"
		}]],
		bar: false
	}), [
		"系统 · 操作暂未确认",
		...introduction ? [introduction] : [],
		"先核对当前进度，避免重复操作。",
		reason,
		"可选指令：",
		"核对当前进度 · /继续引导",
		"暂离教学 · /退出引导"
	], void 0, "recovery");
}
async function startOnboardingAfterPrologue(event, introduction, entered = false) {
	const result = await requestRobotBusiness(event, "onboarding.view", {}, parseOnboarding);
	const uid = result.middleware.identity.account.playerId;
	if (uid !== null) event.uid = uid;
	if (result.success && result.branch === "business") {
		if (result.data.status === "active" || result.data.status === "soft") {
			await showOnboarding(event, entered && result.data.phase === "checkin" ? {
				...result.data,
				title: "引气成功"
			} : result.data, introduction);
			return true;
		}
		return false;
	}
	if (result.middleware.replies.length) {
		await showOnboardingRecovery(event, /* @__PURE__ */ new Error("教学入口暂被系统检查拦截。请先处理下方提示，再继续引导。"), introduction);
		for (const reply of result.middleware.replies) await sendMiddlewareReply(event, reply);
	}
	return true;
}

//#endregion
export { listenOnboarding, onboardingContent, sendTeachingMessage, showOnboarding, showOnboardingRecovery, startOnboardingAfterPrologue };