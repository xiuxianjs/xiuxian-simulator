import { trackAction } from "../analytics/index.js";
import { commandText } from "../utils/commandPrefix.js";
import { markdownButtonLabel } from "../utils/buttonLabel.js";
import { FormatGui } from "../utils/messageHelper.js";
import { sendMiddlewareReply } from "./middlewareReply.js";
import { newcomerArrivalAction } from "../constants/newcomerGuide.js";
import { guideText } from "./onboarding/aiNarration.js";
import { sendTeachingMessage, showOnboardingRecovery, startOnboardingAfterPrologue } from "./onboarding/context.js";
import { Format } from "alemonjs";

//#region src/response/resGuide.ts
var resGuide_default = async (event, result) => {
	const action = result.guide;
	if (result.reason === "GUIDE" && !action && result.replies.length) {
		for (const reply of result.replies) {
			if (reply.buttons.some((button) => button.command === "/引气入体")) {
				const lines = [
					reply.heading,
					reply.text,
					reply.quote
				].filter((line) => Boolean(line));
				const buttons = reply.buttons.map((button) => ({
					...button,
					autoEnter: true
				}));
				await sendTeachingMessage(event, FormatGui({
					isPrivate: event.isPrivate ?? event.name.startsWith("private."),
					bid: event.UserId,
					title: reply.title,
					content: Format.createMarkdown().addText(lines.join("\n")),
					bar: buttons
				}), [
					reply.title,
					...lines,
					...buttons.map((button) => button.command)
				], void 0, "arrival", Promise.resolve(result.identity?.account.playerId ?? event.uid));
				continue;
			}
			await sendMiddlewareReply(event, {
				...reply,
				buttons: reply.buttons.map((button) => ({
					...button,
					autoEnter: true
				}))
			});
		}
		return false;
	}
	if (result.reason !== "GUIDE" || !action || action.action === "cleared") return true;
	const uid = result.identity?.account.playerId;
	if (uid && (action.action === "entered" || action.action === "completed" || action.action === "skipped" || action.action === "promotion-failed")) {
		event.uid = uid;
		trackAction(uid, "onboarding_arrival", `教学/${action.action}`, action.action === "promotion-failed" ? "fail" : "success");
	}
	for (const reply of result.replies.slice(0, -1)) await sendMiddlewareReply(event, reply);
	const presentation = action.presentation;
	if (action.action === "completed" || action.action === "skipped" || action.action === "entered") try {
		if (await startOnboardingAfterPrologue(event, presentation.text, action.action === "entered")) return false;
	} catch (error) {
		await showOnboardingRecovery(event, error, presentation.text);
		return false;
	}
	const text = await guideText(presentation.text);
	const md = Format.createMarkdown();
	if (presentation.heading) {
		md.addBold(presentation.heading);
		md.addNewline();
	}
	md.addText(text);
	for (const [index, advice] of presentation.advice.entries()) {
		if (index === 0) md.addNewline();
		md.addButton(markdownButtonLabel(commandText(advice.command)), { data: commandText(advice.command) });
		md.addText(`：${advice.description}`);
		md.addNewline();
	}
	await sendTeachingMessage(event, FormatGui({
		isPrivate: event.isPrivate ?? event.name.startsWith("private."),
		bid: event.UserId,
		title: presentation.title,
		content: Format.createMarkdown().addBlockquote(md),
		bar: presentation.showActionBar ? [newcomerArrivalAction] : false
	}), [
		presentation.title,
		presentation.heading,
		text,
		...presentation.advice.map((advice) => `${commandText(advice.command)}：${advice.description}`),
		...presentation.showActionBar ? [commandText(newcomerArrivalAction.command)] : []
	].filter(Boolean), void 0, "prologue");
	return false;
};

//#endregion
export { resGuide_default as default };