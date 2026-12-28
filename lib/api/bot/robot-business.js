import { trackTeachingReceipt } from "../../analytics/index.js";
import { createBackendReadRequestContext, createBackendRequestContext } from "./context.js";
import { measureTransportStageSync } from "../../utils/transportTiming.js";
import { seedPresentationAccess } from "./presentation-access-state.js";
import { BackendAPIError, requestBackend, writeContext } from "./client.js";
import { parseOnboarding } from "./onboarding.js";
import { businessInputFromEvent, capturePrivateTargetRecovery, parseRobotMiddlewareResult } from "./middleware-entry.js";
import { beginGamePresentation } from "../../utils/gamePresentation.js";
import { validateHomeOverview } from "./player-overview.js";
import { logger } from "alemonjs";
import { setTimeout as setTimeout$1 } from "node:timers/promises";

//#region src/api/bot/robot-business.ts
const inFlightRetryDelays = [
	1e3,
	2e3,
	3e3
];
function isRobotPublicEntry(operation) {
	return operation === "account.register" || operation === "navigation.strategy" || operation === "navigation.more" || operation === "navigation.help" || operation === "glossary.query" || operation === "glossary.category" || operation === "tianshu.content";
}
async function requestRobotBusiness(event, operation, args, decode, request) {
	await beginGamePresentation(event);
	const input = businessInputFromEvent(event);
	if (operation === "account.bind-phone") input.messageText = "/绑定手机";
	if (operation === "account.register" && event.Platform === "qq-bot" && event.Target?.scope === "group") {
		args = {
			...args,
			qqGroup: true
		};
		input.channelId = event.Target.targetId;
	}
	const suggestsTargets = args.suggestTargets === true;
	if (suggestsTargets) delete input.channelId;
	if (event.Target?.scope === "group" && (suggestsTargets || operation === "activity.spring" || operation === "daily-fortune.claim" || operation === "wanhuafang.command")) input.channelId = event.Target.targetId;
	const benefitPage = operation === "account.group-benefit" && args.pageOnly === true;
	const storagePage = (operation === "storage.props" || operation === "storage.materials") && args.pageOnly === true;
	const petLoadoutPage = (operation === "spirit-pet.loadout-overview" || operation === "spirit-pet.loadout-candidates") && args.pageOnly === true;
	const petPage = petLoadoutPage ? Number(args.page) : 0;
	if (benefitPage || storagePage || petLoadoutPage) {
		args = { ...args };
		delete args.pageOnly;
		if (petLoadoutPage && operation === "spirit-pet.loadout-overview") delete args.page;
	}
	const parameters = {
		...storagePage || benefitPage ? { headers: { [storagePage ? "X-QQ-Storage-Page" : "X-QQ-Benefit-Page"]: "v1" } } : {},
		...Number.isSafeInteger(petPage) && petPage > 0 ? { headers: { "X-QQ-Pet-Loadout-Page": `v1/${petPage}` } } : {},
		path: { operation },
		body: {
			...input,
			arguments: args
		},
		...writeContext(request ?? (operation === "shop-raid.board" || operation === "checkin.view" || operation === "storyline.state" || operation === "sponsor.payment-state" || operation === "normal.payment-state" ? createBackendReadRequestContext() : createBackendRequestContext(event, operation === "sponsor.payment-timeout" || operation === "normal.payment-timeout" ? operation : operation.startsWith("onboarding.") || operation.startsWith("shop-raid.") ? operation : void 0)))
	};
	const originalRecovery = capturePrivateTargetRecovery(event, input);
	const parse = (value, recovery) => {
		const parsed = parseRobotBusinessEnvelope(value, event.UserId, decode, isRobotPublicEntry(operation));
		trackTeachingReceipt(value, parsed.middleware.identity.account.playerId);
		recovery?.record(parsed.middleware);
		return parsed;
	};
	let result;
	try {
		result = await requestBackend(event.UserId, "post_v2_robot_business_operation", parameters);
	} catch (error) {
		if (error instanceof BackendAPIError && error.code === "IDEMPOTENCY_IN_PROGRESS") for (let attempt = 0;; attempt++) {
			if (attempt >= inFlightRetryDelays.length) throw error;
			await setTimeout$1(inFlightRetryDelays[attempt]);
			try {
				const recovery = capturePrivateTargetRecovery(event, input);
				return parse(await requestBackend(event.UserId, "post_v2_robot_business_operation", parameters), recovery);
			} catch (retryError) {
				if (!(retryError instanceof BackendAPIError) || retryError.code !== "IDEMPOTENCY_IN_PROGRESS") throw retryError;
			}
		}
		if (!(operation === "pvp.robbery.triple" || operation === "skill-books.batch-decompose" || operation === "skill-books.batch-decompose-confirm-reference" || operation === "cave.accelerate" && args.mode === "all" && args.accelerator === "ripen") || !(error instanceof BackendAPIError) || error.code !== "SDK_TIMEOUT" && error.status !== 504) throw error;
		for (const wait of [
			0,
			500,
			1500
		]) {
			if (wait) await setTimeout$1(wait);
			try {
				const recovery = capturePrivateTargetRecovery(event, input);
				return parse(await requestBackend(event.UserId, "post_v2_robot_business_receipt", {
					...parameters,
					timeoutMs: 1500
				}), recovery?.scope === originalRecovery?.scope ? originalRecovery : void 0);
			} catch (lookupError) {
				if (!(lookupError instanceof BackendAPIError) || lookupError.code !== "ROBOT_RECEIPT_NOT_READY") break;
			}
		}
		throw new BackendAPIError("暂未查到本次回执。", "ROBOT_RECEIPT_UNAVAILABLE");
	}
	return parse(result, originalRecovery);
}
function parseRobotBusinessEnvelope(value, bid, decode, publicRead = false) {
	const invalid = () => {
		throw new BackendAPIError("机器人业务响应不完整", "SDK_INVALID_RESPONSE");
	};
	if (!value || typeof value !== "object" || Array.isArray(value)) return invalid();
	const result = value;
	if (typeof result.success !== "boolean" || !["business", "middleware"].includes(String(result.branch))) return invalid();
	const middleware = parseRobotMiddlewareResult(result.middleware, bid, false, publicRead);
	if (middleware.resourceSettlement !== void 0) return invalid();
	if (!result.success) {
		if (result.data !== void 0 || !(result.branch === "middleware" && middleware.outcome === "reject" || result.branch === "business" && middleware.outcome === "allow")) return invalid();
		return {
			success: false,
			branch: result.branch,
			middleware
		};
	}
	if (result.branch === "middleware") {
		if (middleware.reason === "TASK_ERROR" || middleware.outcome === "allow" && middleware.reason !== "UNREGISTERED" || result.data !== void 0) return invalid();
		return {
			success: true,
			branch: "middleware",
			middleware
		};
	}
	const uid = middleware.identity.account.playerId;
	if (middleware.outcome !== "allow" || uid === null && !publicRead) return invalid();
	const data = decode(result.data, uid ?? 0);
	const followup = {};
	if (typeof result.springHint === "string" && /^新春：[一-龥， ·]{1,64}$/u.test(result.springHint)) followup.springHint = result.springHint;
	if (result.onboardingPending !== void 0 && result.onboardingPending !== false) followup.onboardingPending = true;
	if (result.onboarding !== void 0 && !followup.onboardingPending) try {
		const view = parseOnboarding(result.onboarding);
		if (![
			"active",
			"soft",
			"completed"
		].includes(view.status)) throw new Error("结算后的指引状态无效");
		followup.onboarding = view;
	} catch (error) {
		logger.warn("[onboarding] 结算后的指引无法解析，保留实际业务回执", error);
		followup.onboardingPending = true;
	}
	return {
		success: true,
		branch: "business",
		middleware,
		data,
		...followup
	};
}
function parseRobotBusinessResult(value, bid) {
	return parseRobotBusinessEnvelope(value, bid, (data, uid) => validateHomeOverview(data, uid));
}
async function getRobotHomeOverview(event) {
	const input = measureTransportStageSync("home.api.input", () => ({
		body: businessInputFromEvent(event),
		...writeContext(createBackendRequestContext(event))
	}), event);
	const bid = event.UserId;
	const recovery = capturePrivateTargetRecovery(event, input.body);
	const result = await requestBackend(bid, "post_v2_robot_home_overview", input);
	const parsed = measureTransportStageSync("home.response.validate", () => parseRobotBusinessResult(result, bid), event);
	trackTeachingReceipt(result, parsed.middleware.identity.account.playerId);
	recovery?.record(parsed.middleware);
	if (parsed.success && parsed.branch === "business" && parsed.data.presentationAccess) seedPresentationAccess(event, bid, parsed.data.presentationAccess.features);
	return parsed;
}

//#endregion
export { getRobotHomeOverview, isRobotPublicEntry, parseRobotBusinessEnvelope, parseRobotBusinessResult, requestRobotBusiness };