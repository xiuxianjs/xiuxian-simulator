import { trackAction } from "../../analytics/index.js";
import { logger } from "alemonjs";

//#region src/response/onboarding/telemetry.ts
const steps = /* @__PURE__ */ new Map([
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
	trackAction(uid, "onboarding_operation", `教学/${step}`, outcome === "success" || outcome === "pending" ? "success" : "fail", view?.version ?? 0, {
		flow: 2,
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
		flow: 2,
		phase,
		event,
		outcome
	});
}

//#endregion
export { guestStep, lessonResult, lessonStep };