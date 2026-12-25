import { getBackendPresentationAccess } from "../api/bot/tianshu-content.js";
import { authorizedCaller, authorizedEvent } from "./access.js";
import { object } from "./schema.js";
import { Expose, getCurrentEvent, logger } from "alemonjs";

//#region src/expose/market-events.ts
const protocol = "agent.public-alert.v1";
const categories = /* @__PURE__ */ new Map([
	["equipment", "装备"],
	["profession_tool", "天工"],
	["skill_book", "功法"],
	["soul_artifact", "本命"],
	["prop", "道具"],
	["material", "材料"]
]);
const definition = {
	name: protocol,
	description: "修仙公开动态",
	version: "1.0.0",
	actions: { check_alert_access: Expose.action({
		description: "仅核验本人关注动态所需的当前交易所开放条件。",
		effect: "read",
		inputSchema: object({ event: {
			type: "string",
			enum: ["market_listed"]
		} }),
		outputSchema: object({ allowed: { type: "boolean" } }),
		authorize: (_input, context) => Boolean(authorizedEvent(context).IsPrivate),
		handler: async (_input, context) => {
			const actor = authorizedEvent(context);
			const features = await getBackendPresentationAccess(actor.UserId);
			context.signal.throwIfAborted();
			return { allowed: features.market === true };
		}
	}) },
	events: { market_listed: {
		description: "珍宝楼新挂单，仅限本机器人收到的普通上架回执。可按类别和灵晶单价关注，不支持品名、品阶或全服监控。",
		visibility: "restricted",
		authorizeSubscribe(context) {
			try {
				authorizedCaller(context);
				return true;
			} catch {
				return false;
			}
		},
		schema: object({
			botId: {
				type: "string",
				minLength: 1,
				maxLength: 128
			},
			key: {
				type: "string",
				minLength: 1,
				maxLength: 64
			},
			category: {
				type: "string",
				enum: [...categories.values()]
			},
			value: {
				type: "integer",
				minimum: 1,
				maximum: Number.MAX_SAFE_INTEGER
			},
			unit: {
				type: "string",
				enum: ["灵晶"]
			},
			summary: {
				type: "string",
				minLength: 1,
				maxLength: 160
			}
		})
	} }
};
const gamePublisher = Expose.create();
const publisher = gamePublisher;
if (typeof publisher.emit === "function") gamePublisher.provide(definition);
function publishMarketListing(listingId, categoryCode, price, quantity) {
	const event = getCurrentEvent();
	const category = categories.get(categoryCode);
	if (!publisher.emit || event?.Platform !== "qq-bot" || !event.BotId || !category || ![
		listingId,
		price,
		quantity
	].every((value) => Number.isSafeInteger(value) && Number(value) > 0)) return;
	try {
		if (publisher.emit(protocol, "market_listed", {
			botId: event.BotId,
			key: String(listingId),
			category,
			value: price,
			unit: "灵晶",
			summary: `珍宝楼 · ${category} × ${quantity}，单价 ${price} 灵晶。挂单 #${listingId}，请在珍宝楼核对当前库存。`
		}).dropped) logger.warn("珍宝楼提醒队列已满，部分通知未入队");
	} catch {
		logger.warn("珍宝楼上架已结算，动态发布失败");
	}
}

//#endregion
export { gamePublisher, publishMarketListing };