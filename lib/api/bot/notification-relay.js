import { getAppConfig } from "../../utils/appConfig.js";
import { observeBackendRequest } from "./backend-availability.js";
import { getNotificationBackendConfig, getWorkerBackendConfig } from "./config.js";
import { NotificationReceiptLookupUnavailableError, notificationRequestContext, notificationRequestError } from "./notification-error.js";
import { backendConnectionPools } from "./connection-pools.js";
import { measureTransportStage } from "../../utils/transportTiming.js";
import axios from "axios";

//#region src/api/bot/notification-relay.ts
function relayClient() {
	const config = getNotificationBackendConfig();
	const context = notificationRequestContext(config.timeoutMs);
	return {
		client: axios.create({
			...backendConnectionPools,
			baseURL: config.url,
			timeout: config.timeoutMs,
			headers: config.headers,
			...config.channelMode ? { maxRedirects: 0 } : {}
		}),
		context,
		config
	};
}
async function post(path, body) {
	const { client, context, config } = relayClient();
	const endpoint = `${config.apiBase}/v1/internal/notification-relay${path}`;
	try {
		const headers = { "X-Request-ID": context.requestId };
		if (path === "/subscription") headers["X-Notification-View"] = "delivery-v1";
		return (await observeBackendRequest(config, () => client.post(endpoint, body, { headers }))).data.data;
	} catch (error) {
		throw notificationRequestError(endpoint, error, context);
	}
}
async function claimNotificationRelay(eventType, consumer, lane) {
	return (await post("/claim", {
		eventType,
		consumer,
		...lane ? { lane } : {}
	})).event;
}
async function canDeliverNotificationRelay(eventId, consumer, playerId) {
	const result = await post("/delivery-check", {
		eventId,
		consumer,
		playerId
	});
	if (typeof result?.allowed !== "boolean") throw new Error("通知投递校验回执不完整");
	return result.allowed;
}
async function beginNotificationRelayDelivery(eventId, consumer, playerId) {
	const result = await post("/delivery-start", {
		eventId,
		consumer,
		playerId
	});
	if (result?.allowed === false) return null;
	if (result?.allowed !== true || typeof result.token !== "string" || !/^[a-f0-9]{64}$/.test(result.token)) throw new Error("通知发送凭据回执不完整");
	return result.token;
}
async function finishNotificationRelayDelivery(playerId, token) {
	await post("/delivery-finish", {
		playerId,
		token
	});
}
async function acknowledgeNotificationRelay(eventId, consumer, delivery) {
	const body = {
		eventId,
		consumer,
		delivery
	};
	try {
		await post("/ack", body);
	} catch (error) {
		if (!(error instanceof Error)) throw error;
		const { status, code } = error;
		if (!(status === void 0 ? [
			"ECONNABORTED",
			"ETIMEDOUT",
			"ECONNRESET",
			"EPIPE",
			"ERR_NETWORK"
		].includes(code ?? "") : [
			500,
			502,
			503,
			504
		].includes(status))) throw error;
		await post("/ack", body);
	}
}
async function retryNotificationRelay(eventId, consumer, error) {
	await post("/retry", {
		eventId,
		consumer,
		error: error instanceof Error ? error.message : String(error),
		...error instanceof NotificationReceiptLookupUnavailableError ? { receiptLookupUnavailable: true } : {}
	});
}
async function archiveNotificationRelay(bid, key, data, playerId) {
	await post("/archive", {
		bid,
		key,
		data,
		playerId
	});
}
/**
* 登记平台地址及其所属玩家，供 Go 认领旧消息池时确定通知归属。
* playerId 是机器人已解析出的游戏玩家 ID；未知时省略，服务端回退到账号匹配。
*/
async function registerNotificationRecipient(uid, cid, playerId, traceEvent) {
	if (!uid && !cid) return;
	const owner = Number.isSafeInteger(playerId) && playerId > 0 ? playerId : void 0;
	await measureTransportStage("notification.recipient", () => post("/recipient", {
		botId: notificationBotId(),
		uid: uid ?? "",
		cid: cid ?? "",
		...owner === void 0 ? {} : { playerId: owner }
	}), traceEvent);
}
const notificationBotId = () => {
	const config = getNotificationBackendConfig();
	return config.channelMode ? config.channelBotId : String(getAppConfig()?.botId ?? "xiuxian");
};
async function getLegacySentNotificationIDs() {
	const data = await post("/legacy-sent-ids", { botId: notificationBotId() });
	if (!data || !Array.isArray(data.ids) || data.ids.some((id) => typeof id !== "string")) throw new Error("旧消息去重回执不完整");
	return new Set(data.ids);
}
async function markLegacyNotificationSent(messageId) {
	await post("/legacy-sent", {
		botId: notificationBotId(),
		messageId
	});
}
/** When Node owns the schedule, it triggers the same Go scanner the autonomous Worker uses. */
async function scanLegacyNotificationPool() {
	getWorkerBackendConfig();
	const { client, context, config } = relayClient();
	await observeBackendRequest(config, () => client.post(`${config.apiBase}/v1/internal/workers/push-message-relay/run`, {}, { headers: { "X-Request-ID": context.requestId } }));
}
async function getNotificationSubscriptionTarget(playerId) {
	const data = await post("/subscription", { playerId });
	if (data === null) return null;
	if (!data || typeof data.platform !== "string" || typeof data.channelId !== "string" || !["group", "channel"].includes(data.targetScope) || typeof data.isEnabled !== "boolean" || data.botId !== null && typeof data.botId !== "string") throw new Error("通知订阅目标数据不完整");
	return data;
}
async function recordNotificationSubscriptionDelivery(playerId, target, failure) {
	const { platform, channelId, botId, targetScope } = target;
	await post("/subscription/receipt", {
		playerId,
		target: {
			platform,
			channelId,
			botId,
			targetScope
		},
		failure: failure ?? null
	});
}

//#endregion
export { acknowledgeNotificationRelay, archiveNotificationRelay, beginNotificationRelayDelivery, canDeliverNotificationRelay, claimNotificationRelay, finishNotificationRelayDelivery, getLegacySentNotificationIDs, getNotificationSubscriptionTarget, markLegacyNotificationSent, recordNotificationSubscriptionDelivery, registerNotificationRecipient, retryNotificationRelay, scanLegacyNotificationPool };