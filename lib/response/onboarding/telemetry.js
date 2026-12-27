import { trackAction } from "../../analytics/index.js";
import { getCommandPrefix } from "../../utils/commandPrefix.js";
import { canonicalOnboardingCommand } from "./policy.js";
import { logger } from "alemonjs";

//#region src/response/onboarding/telemetry.ts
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
	return {
		rendered,
		autoEnter,
		serverActions: view?.actions.length,
		expectedActions: actions.length,
		renderedActions: actions.filter((a) => commands.has(canonicalOnboardingCommand(a.command))).length
	};
}
function lessonStep(command) {
	const stage = /^主线挑战 1-([123])$/.exec(command);
	if (stage) return "challenge_" + stage[1];
	if (/^主线扫荡 1-1 [1-9]\d{0,3}$/.test(command)) return "sweep";
	return steps.get(command);
}
function lessonResult(uid, command, view, version) {
	const step = lessonStep(command);
	if (!step) return;
	if (!uid || !Number.isSafeInteger(uid) || uid < 1) {
		guestStep(step, "operation", "unresolved");
		return;
	}
	const control = step === "exit" || step === "resume";
	const completedControl = step === "exit" ? view?.status === "exited" : view?.status === "active" || view?.status === "soft" || view?.status === "completed";
	const outcome = view?.outcome ?? (view ? control && completedControl ? "success" : "unconfirmed" : "unknown");
	if (step === "breakthrough" && outcome === "success" && view?.screen === "breakthrough_done") trackAction(uid, "onboarding_breakthrough", "教学/breakthrough", "success", view.version, {
		flow: 3,
		version,
		sinceCheckinMs: view.sinceCheckinMs
	});
	trackAction(uid, "onboarding_operation", `教学/${step}`, outcome === "success" || outcome === "pending" ? "success" : "fail", view?.version ?? 0, {
		flow: 3,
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
		flow: 3,
		phase,
		event,
		outcome
	});
}

//#endregion
export { guestStep, lessonResult, lessonStep, teachingButtons };