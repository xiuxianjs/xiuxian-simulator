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
	const errandsBubble = operation === "task-panel.view" && args.tab === "待办" && args.bubbleOnly === true;
	const bossBubble = operation === "world-boss.challenge" && args.bubbleOnly === true;
	const towerBatchBubble = operation === "ranking.batch-challenge" && args.bubbleOnly === true;
	const dailyBubble = operation === "checkin.routine" && args.bubbleOnly === true;
	const meditationBubble = (operation === "meditation.start" || operation === "meditation.end") && args.bubbleOnly === true;
	const petBubble = args.bubbleOnly === true && [
		"spirit-pet.move",
		"spirit-pet.move-out-confirm",
		"spirit-pet.replacement-confirm",
		"spirit-pet.select",
		"spirit-pet.claim",
		"spirit-pet.claim-page",
		"spirit-pet.abandon-confirm",
		"spirit-pet.play",
		"spirit-pet.growth-confirm",
		"spirit-pet.training-confirm"
	].includes(operation);
	if (bossBubble || towerBatchBubble || errandsBubble || dailyBubble || meditationBubble || petBubble) {
		args = { ...args };
		delete args.bubbleOnly;
	}
	const pasture = operation === "spirit-pet.pasture" && args.pageOnly === true ? args.page === void 0 ? "v1/home" : `v1/${Number(args.page)}/${Number(args.bloodline ?? 0)}` : "";
	if (pasture) {
		args = { ...args };
		delete args.pageOnly;
		delete args.page;
		delete args.bloodline;
	}
	const masterView = operation === "master.info" && typeof args.masterView === "string" ? args.masterView : void 0;
	if (masterView !== void 0) {
		args = { ...args };
		delete args.masterView;
	}
	const treasureView = operation === "treasures.overview" && typeof args.treasureView === "string" ? args.treasureView : void 0;
	if (treasureView !== void 0) {
		args = { ...args };
		delete args.treasureView;
	}
	const storylinePage = operation === "guild.storyline-home" && (args.pageOnly === "home" || args.pageOnly === "rewards") ? args.pageOnly : void 0;
	const benefitPage = operation === "account.group-benefit" && args.pageOnly === true;
	const storagePage = args.pageOnly === true && [
		"storage.props",
		"storage.materials",
		"spirit-pet.storage",
		"spirit-pet.collection",
		"spirit-pet.history",
		"spirit-pet.market-sellable",
		"spirit-pet.encounter-page",
		"spirit-pet.replacement-options",
		"spirit-pet.abandon-preview"
	].includes(operation);
	const petLoadoutPage = (operation === "spirit-pet.loadout-overview" || operation === "spirit-pet.loadout-candidates") && args.pageOnly === true;
	const proposalPage = operation === "companion.propose" && args.mode === "friends" && args.pageOnly === true;
	const listPage = args.pageOnly === true && [
		"teams.invitations",
		"teams.applications",
		"teams.my-applications",
		"guild.members",
		"guild.red-packets",
		"guild.my-red-packets",
		"friends.requests",
		"friends.blocklist",
		"titles.overview",
		"leaderboard.popularity",
		"leaderboard.realm",
		"leaderboard.realm-region",
		"master.ranking",
		"player-shop.ranking"
	].includes(operation);
	const requestedPage = petLoadoutPage || listPage || proposalPage ? Number(args.page) : 0;
	if (storylinePage || benefitPage || storagePage || petLoadoutPage || listPage || proposalPage) {
		args = { ...args };
		delete args.pageOnly;
		if (listPage && operation !== "guild.members" || petLoadoutPage && operation === "spirit-pet.loadout-overview") delete args.page;
	}
	const parameters = {
		...treasureView ? { headers: { "X-QQ-Treasure-View": `v1/${treasureView}` } } : {},
		...masterView || petBubble ? { headers: { [masterView ? "X-QQ-Master-Info" : "X-QQ-Pet-Bubble"]: masterView ?? "v1" } } : {},
		...towerBatchBubble || bossBubble ? { headers: { [bossBubble ? "X-QQ-World-Boss" : "X-QQ-Tower-Batch"]: "v1" } } : {},
		...dailyBubble || errandsBubble ? { headers: { [dailyBubble ? "X-QQ-Daily-Routine" : "X-QQ-Errands"]: "v1" } } : {},
		...pasture || meditationBubble ? { headers: { [pasture ? "X-QQ-Pet-Pasture" : "X-QQ-Meditation-Bubble"]: pasture || "v1" } } : {},
		...storagePage || benefitPage ? { headers: { [storagePage ? "X-QQ-Storage-Page" : "X-QQ-Benefit-Page"]: "v1" } } : {},
		...storylinePage ? { headers: { "X-QQ-Guild-Storyline": `v1/${storylinePage}` } } : {},
		...Number.isSafeInteger(requestedPage) && requestedPage > 0 ? { headers: { [listPage || proposalPage ? "X-QQ-List-Page" : "X-QQ-Pet-Loadout-Page"]: `v1/${requestedPage}` } } : {},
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