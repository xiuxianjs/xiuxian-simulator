import { isShopPurchaseReference } from "./interaction-overview.js";
import { parseBackendCompanionShopPreview } from "./companion-shop-purchase.js";

//#region src/api/bot/companion-shop-robot.ts
function parseRobotCompanionShopPurchase(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("道侣商店结算响应不完整");
	const data = value;
	if (data.mode === "quote") {
		const p = data.preview;
		if (p?.shopCode !== "DAOLV" || typeof p.name !== "string" || !p.name || typeof p.paid !== "string" || !p.paid.trim() || ![
			p.productId,
			p.buyCount,
			p.granted
		].every((n) => typeof n === "number" && Number.isSafeInteger(n) && n > 0) || !isShopPurchaseReference(data.reference) || [..."/道侣商店兑换 确认 " + data.reference].length > 80) throw new Error("道侣商店报价无效");
		return {
			mode: "quote",
			reference: data.reference,
			productId: p.productId,
			name: p.name,
			paid: p.paid,
			count: p.buyCount,
			grantQuantity: p.granted
		};
	}
	if (data.mode === "preview") return {
		mode: "preview",
		...parseBackendCompanionShopPreview(data)
	};
	if (data.mode !== "result" || typeof data.name !== "string" || typeof data.paid !== "string" || ![data.granted, data.buyCount].every((value) => typeof value === "number" && Number.isSafeInteger(value) && value > 0)) throw new Error("道侣商店结算响应不完整");
	return {
		mode: "result",
		name: data.name,
		paid: data.paid,
		granted: data.granted,
		buyCount: data.buyCount
	};
}

//#endregion
export { parseRobotCompanionShopPurchase };