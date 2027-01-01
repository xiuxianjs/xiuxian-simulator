import { trackAction } from "../../analytics/index.js";
import { getCommandPrefix } from "../../utils/commandPrefix.js";
import { canonicalOnboardingCommand } from "./policy.js";
import { createRequire } from "node:module";
import { logger } from "alemonjs";

//#region src/response/onboarding/telemetry.ts
const pluginVersion = (() => {
	try {
		return String(createRequire(import.meta.url)("../../../package.json").version);
	} catch {
		return "unknown";
	}
})();
const lessonFlow = {
	flow: 3,
	revision: "3.4",
	pluginVersion
};
const steps = /* @__PURE__ */ new Map([
	["闭关", "seclusion"],
	["签到", "checkin"],
	["查看主线 1", "chapter"],
	["领取宝箱 1", "claim"],
	["普攻", "attack"],
	["自动", "auto"],
	["我的境界", "realm"],
	["突破", "breakthrough"],
	["退出引导", "exit"],
	["继续引导", "resume"]
]);
function teachingButtons(nodes, view, phase) {
	let rendered = 0;
	let autoEnter = 0;
	const commands = /* @__PURE__ */ new Set();
	const walk = (items) => {
		for (const item of items) {
			if (!item || typeof item !== "object") continue;
			const node = item;
			if ((node.type === "Button" || node.type === "MD.button") && node.options?.data && node.options.type !== "link") {
				rendered++;
				if (node.options.autoEnter) autoEnter++;
				commands.add(canonicalOnboardingCommand(node.options.data, getCommandPrefix()));
			}
			if (Array.isArray(node.value)) walk(node.value);
		}
	};
	walk(nodes);
	const actions = view?.screen === "breakthrough_done" ? [{ command: "/继续引导" }, { command: "/我" }] : phase === "arrival" ? [{ command: "/引气入体" }] : view?.actions ?? [];
	const entries = [...view?.entries ?? [], ...view?.branchMenu?.items ?? []];
	const missing = (items) => items.map((a) => canonicalOnboardingCommand(a.command)).filter((cmd) => !commands.has(cmd));
	const missingActions = missing(actions);
	const missingEntries = missing(entries);
	return {
		missingKinds: [...new Set([...missingActions, ...missingEntries].map((cmd) => {
			if (cmd === "元婴道途") return "soul_path";
			return cmd.startsWith("继续引导 ") ? "branch" : lessonStep(cmd) ?? "other";
		}))],
		missingActionSlots: actions.flatMap((a, i) => missingActions.includes(canonicalOnboardingCommand(a.command)) ? [i] : []),
		missingEntrySlots: entries.flatMap((a, i) => missingEntries.includes(canonicalOnboardingCommand(a.command)) ? [i] : []),
		rendered,
		autoEnter,
		serverActions: view?.actions.length,
		expectedActions: actions.length,
		expectedEntries: entries.length,
		renderedEntries: entries.length - missingEntries.length,
		renderedActions: actions.length - missingActions.length
	};
}
function lessonStep(command) {
	const stage = /^主线挑战 1-([1-9]\d{0,3})$/.exec(command);
	if (stage) return "challenge_" + stage[1];
	if (/^主线扫荡 1-1 [1-9]\d{0,3}$/.test(command)) return "sweep";
	return steps.get(command);
}
function lessonOffer(uid, view, meta, delivered, buttons) {
	const complete = delivered && buttons?.missingKinds.length === 0;
	const available = view.actions.flatMap((action, index) => {
		const step = lessonStep(canonicalOnboardingCommand(action.command));
		return step && buttons && !buttons.missingActionSlots.includes(index) ? [step] : [];
	});
	const detail = {
		...meta,
		available,
		delivered,
		block: view.blockReason
	};
	if (view.resumeFrom) {
		const reason = view.resumeFrom === "exited" ? "explicit_exit" : "natural";
		const day = (ms) => Math.floor((ms + 288e5) / 864e5);
		trackAction(uid, "onboarding_resume_reason", `教学/${reason}`, complete ? "success" : "fail", view.version, {
			...detail,
			reason,
			crossDaySinceCheckin: view.checkinAtMs ? day(Date.now()) > day(view.checkinAtMs) : void 0
		});
	}
	if (view.recoveredFirstBattle) {
		const outcome = view.recoveredFirstBattle;
		trackAction(uid, "onboarding_first_battle_result", `教学/${outcome}`, outcome === "success" ? "success" : "fail", view.version, {
			...meta,
			outcome,
			recovered: true,
			stars: view.stars ?? 0
		});
	}
	const claimOffered = view.actions.some((a) => lessonStep(canonicalOnboardingCommand(a.command)) === "claim");
	const firstBattle = view.firstBattleResult === true || view.recoveredFirstBattle !== void 0;
	if (view.screen === "explore_1" || firstBattle || claimOffered) {
		const claimRendered = available.includes("claim");
		trackAction(uid, "onboarding_chest_offer", "教学/chest", delivered && claimRendered ? "success" : "fail", view.version, {
			...detail,
			claimRendered,
			claimOffered,
			stars: view.stars,
			firstBattle
		});
	}
	if (available.includes("breakthrough")) trackAction(uid, "onboarding_growth_ready", "教学/breakthrough", delivered ? "success" : "fail", view.version, detail);
	if (view.screen === "chapter") trackAction(uid, "onboarding_first_battle_offer", "教学/chapter", complete && available.includes("challenge_1") ? "success" : "fail", view.version, detail);
	if (view.pendingChoice === "claim") trackAction(uid, "onboarding_claim_offer", view.phase === "farm" ? "教学/farm" : "教学/other", complete && available.length ? "success" : "fail", view.version, detail);
	if (view.outcome === "defeat" || view.pendingChoice === "defeat") {
		const growth = available.includes("breakthrough") ? "breakthrough" : available.includes("sweep") ? "sweep" : "none";
		trackAction(uid, "onboarding_defeat_offer", `教学/${growth}`, complete ? "success" : "fail", view.lossStreak ?? 1, {
			...detail,
			stage: view.battleStage,
			growth
		});
	}
	if (view.phase === "milestone.soul-path" && view.branchMenu && complete) trackAction(uid, "onboarding_reminder_shown", meta.source === "followup" ? "教学/followup" : meta.source === "home" ? "教学/home" : "教学/direct", "success", view.version, meta);
}
function lessonMenuChoice(uid, origin, step, outcome) {
	const { view, receiptId } = origin;
	const options = view.actions.map((a) => lessonStep(canonicalOnboardingCommand(a.command)));
	const detail = {
		...lessonFlow,
		receiptId,
		checkinAtMs: view.checkinAtMs,
		screen: view.screen,
		version: view.version,
		step,
		outcome
	};
	if (options.includes("claim") && (step === "claim" || step.startsWith("challenge_") || step === "detail" || step === "exit")) trackAction(uid, "onboarding_chest_choice", `教学/${step}`, "success", view.version, detail);
	if (options.includes("breakthrough") && [
		"breakthrough",
		"realm",
		"exit"
	].includes(step)) trackAction(uid, "onboarding_breakthrough_choice", `教学/${step}`, "success", view.version, detail);
}
function lessonResult(uid, command, view, version, origin) {
	const step = lessonStep(command);
	if (!step) return;
	if (!uid || !Number.isSafeInteger(uid) || uid < 1) {
		guestStep(step, "operation", "unresolved");
		return;
	}
	const control = step === "exit" || step === "resume";
	const completedControl = step === "exit" ? view?.status === "exited" : view?.status === "active" || view?.status === "soft" || view?.status === "completed";
	const outcome = view?.outcome ?? (view ? control && completedControl ? "success" : "unconfirmed" : "unknown");
	const result = outcome === "success" || outcome === "pending" ? "success" : "fail";
	const cycle = {
		...lessonFlow,
		checkinAtMs: view?.checkinAtMs ?? origin?.view.checkinAtMs,
		receiptId: origin?.receiptId
	};
	const choice = {
		...cycle,
		step,
		outcome,
		version,
		next: view?.screen,
		previousLosses: origin?.view.lossStreak,
		stage: origin?.view.battleStage
	};
	if (view?.firstBattleResult && (outcome === "success" || outcome === "defeat")) trackAction(uid, "onboarding_first_battle_result", `教学/${outcome}`, result, view.version, {
		...choice,
		stars: view.stars ?? 0,
		elapsedMs: origin?.elapsedMs
	});
	if (origin && [
		"success",
		"pending",
		"defeat"
	].includes(outcome)) lessonMenuChoice(uid, origin, step, outcome);
	if (origin?.view.screen === "chapter" && (step === "challenge_1" || step === "chapter")) trackAction(uid, "onboarding_first_battle_choice", `教学/${step}`, result, view?.version ?? 0, choice);
	if (view?.decisionFrom && (completedControl && control || outcome === "success" || outcome === "pending" || outcome === "defeat")) trackAction(uid, `onboarding_${view.decisionFrom}_choice`, `教学/${step}`, "success", view.version, choice);
	if (view?.outcome === "defeat" && view.lossStreak) trackAction(uid, "onboarding_retry_count", `教学/${view.battleStage ?? "unknown"}`, "success", view.lossStreak - 1, {
		...cycle,
		losses: view.lossStreak,
		retries: view.lossStreak - 1
	});
	if (origin?.view.resumeFrom) trackAction(uid, "onboarding_resume_action", `教学/${step}`, result, version ?? 0, {
		...cycle,
		resumeFrom: origin.view.resumeFrom,
		step,
		outcome
	});
	if (origin?.view.phase === "farm" && (step === "sweep" || step.startsWith("challenge_"))) trackAction(uid, "onboarding_route_choice", `教学/${step}`, result, version ?? 0, {
		...cycle,
		next: view?.screen,
		outcome
	});
	if (step === "breakthrough" && outcome === "success" && view?.screen === "breakthrough_done") {
		const completion = {
			...cycle,
			version,
			sinceCheckinMs: view.sinceCheckinMs
		};
		trackAction(uid, "onboarding_breakthrough", "教学/breakthrough", "success", view.version, completion);
		if (view.checkinAtMs && view.sinceCheckinMs !== void 0) trackAction(uid, "onboarding_funnel_completed", "教学/breakthrough", "success", view.sinceCheckinMs, completion);
	}
	trackAction(uid, "onboarding_operation", `教学/${step}`, result, view?.version ?? 0, {
		...cycle,
		outcome,
		version,
		screen: view?.screen,
		phase: view?.phase,
		status: view?.status,
		stars: view?.stars,
		block: view?.blockReason,
		times: step === "sweep" ? Number(command.split(" ").at(-1)) : void 0
	});
}
function guestStep(phase, event, outcome) {
	logger.info("[onboarding] anonymous", {
		...lessonFlow,
		phase,
		event,
		outcome
	});
}

//#endregion
export { guestStep, lessonFlow, lessonMenuChoice, lessonOffer, lessonResult, lessonStep, teachingButtons };