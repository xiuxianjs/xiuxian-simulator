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
	revision: "3.2",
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
	if (origin?.view.resumeFrom) trackAction(uid, "onboarding_resume_action", `教学/${step}`, result, version ?? 0, {
		...lessonFlow,
		resumeFrom: origin.view.resumeFrom,
		receiptId: origin.receiptId,
		step,
		outcome
	});
	if (origin?.view.phase === "farm" && (step === "sweep" || step.startsWith("challenge_"))) trackAction(uid, "onboarding_route_choice", `教学/${step}`, result, version ?? 0, {
		...lessonFlow,
		receiptId: origin.receiptId,
		next: view?.screen,
		outcome
	});
	if (step === "breakthrough" && outcome === "success" && view?.screen === "breakthrough_done") trackAction(uid, "onboarding_breakthrough", "教学/breakthrough", "success", view.version, {
		...lessonFlow,
		version,
		sinceCheckinMs: view.sinceCheckinMs
	});
	trackAction(uid, "onboarding_operation", `教学/${step}`, result, view?.version ?? 0, {
		...lessonFlow,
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
export { guestStep, lessonFlow, lessonResult, lessonStep, teachingButtons };