import { requestBackend } from "./client.js";
import { getBackendSponsorPayment, parsePaymentOrder } from "./sponsor-payment.js";

//#region src/api/bot/payment-orders.ts
async function getPaymentOrders(bid, uid, page) {
	const value = await requestBackend(bid, "get_players_id_payments_orders", {
		path: { id: uid },
		query: {
			page,
			pageSize: 5
		}
	});
	if (!value || typeof value !== "object") throw new Error("订单列表响应不完整");
	const data = value;
	if (!Array.isArray(data.items) || typeof data.total !== "number" || !Number.isSafeInteger(data.total) || data.total < 0) throw new Error("订单列表响应不完整");
	return {
		items: data.items.map((value) => {
			if (!value || typeof value !== "object") throw new Error("订单列表响应不完整");
			const row = value;
			if (typeof row.packageId !== "number") throw new Error("订单列表响应不完整");
			return {
				...parsePaymentOrder(row),
				packageId: row.packageId,
				...typeof row.giftRecipient === "number" && Number.isSafeInteger(row.giftRecipient) && row.giftRecipient > 0 ? { giftRecipient: row.giftRecipient } : {}
			};
		}),
		total: data.total
	};
}

//#endregion
export { getBackendSponsorPayment as getPaymentOrder, getPaymentOrders };