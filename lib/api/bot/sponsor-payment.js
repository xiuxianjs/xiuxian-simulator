import { requestBackend, writeContext } from "./client.js";
import { parsePeriodicPackReceipt } from "./recharge-periodic-packs.js";

//#region src/api/bot/sponsor-payment.ts
const asRow = (value, message) => {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(message);
	return value;
};
const parsePaymentOrder = (value) => {
	const data = asRow(value, "支付订单响应不完整");
	const payAmount = data.payAmount;
	if (data.canPay !== void 0 && typeof data.canPay !== "boolean" || [data.payTime, data.expiresAt].some((time) => time !== void 0 && time !== null && (typeof time !== "string" || !Number.isFinite(Date.parse(time)))) || typeof data.orderNo !== "string" || !data.orderNo || !Number.isSafeInteger(payAmount) || typeof payAmount !== "number" || payAmount < 0 || payAmount === 0 && !(typeof data.crystalFen === "number" && Number.isSafeInteger(data.crystalFen) && data.crystalFen > 0) || typeof data.status !== "string") throw new Error("支付订单响应不完整");
	return {
		orderNo: data.orderNo,
		...typeof data.packageName === "string" ? { packageName: data.packageName } : {},
		...typeof data.payTime === "string" ? { payTime: data.payTime } : {},
		...typeof data.expiresAt === "string" ? { expiresAt: data.expiresAt } : {},
		...typeof data.canPay === "boolean" ? { canPay: data.canPay } : {},
		...data.giftSenderUid && typeof data.uid === "number" && Number.isSafeInteger(data.uid) && data.uid > 0 ? { giftRecipient: data.uid } : {},
		crystalFen: typeof data.crystalFen === "number" ? data.crystalFen : 0,
		payAmount,
		status: data.status,
		...typeof data.createdAt === "string" ? { createdAt: data.createdAt } : {},
		...typeof data.resolutionState === "string" ? { resolutionState: data.resolutionState } : {}
	};
};
var CheckoutPromotionDecodeError = class extends Error {
	orderNo;
	constructor(orderNo) {
		super(`原订单 ${orderNo} 的返利参与说明暂未取得，请先查询原订单，再恢复支付。`);
		this.orderNo = orderNo;
	}
};
async function createBackendSponsorPayment(bid, uid, amountYuan, request) {
	return parseBackendSponsorCheckout(await requestBackend(bid, "post_players_id_payments_orders", {
		path: { id: uid },
		body: {
			kind: "sponsor",
			amountYuan
		},
		...writeContext(request)
	}));
}
function parseBackendSponsorCheckout(value) {
	const data = asRow(value, "支付收银台响应不完整");
	if (typeof data.payUrl !== "string" || !data.payUrl) throw new Error("支付收银台响应不完整");
	if (typeof data.packageName !== "string" || !data.packageName) throw new Error("支付收银台响应不完整");
	const paymentOrder = parsePaymentOrder(data.order);
	if (paymentOrder.status !== "PENDING") throw new Error("新建赞助订单状态异常");
	return {
		order: paymentOrder,
		payUrl: data.payUrl,
		packageName: data.packageName
	};
}
async function getBackendSponsorPayment(bid, uid, orderNo) {
	return parsePaymentOrder(await requestBackend(bid, "get_players_id_payments_orders_orderNo", { path: {
		id: uid,
		orderNo
	} }));
}
async function cancelBackendSponsorPayment(bid, uid, orderNo, request) {
	const data = asRow(await requestBackend(bid, "post_players_id_payments_orders_orderNo_cancel", {
		path: {
			id: uid,
			orderNo
		},
		...writeContext(request)
	}), "取消支付订单响应不完整");
	if (typeof data.cancelled !== "boolean") throw new Error("取消支付订单响应不完整");
	return data.cancelled;
}
async function getBackendNormalPaymentSettlement(bid, uid, orderNo) {
	return parseBackendNormalPaymentSettlement(await requestBackend(bid, "get_players_id_payments_orders_orderNo_settlement", { path: {
		id: uid,
		orderNo
	} }));
}
function parseBackendNormalPaymentSettlement(value) {
	const data = asRow(value, "充值结算回执不完整");
	const rewards = asRow(data.packageRewards, "充值结算回执不完整");
	for (const key of [
		"spiritMilk",
		"spiritStone",
		"spiritCrystal"
	]) if (!Number.isFinite(rewards[key])) throw new Error("充值结算回执不完整");
	for (const key of [
		"items",
		"equipments",
		"skills"
	]) if (!Array.isArray(rewards[key])) throw new Error("充值结算回执不完整");
	if (typeof data.orderNo !== "string" || !Number.isFinite(data.bonusSpiritMilk) || typeof data.monthCardExtended !== "boolean" || typeof data.seclusionPassActivated !== "boolean") throw new Error("充值结算回执不完整");
	const vip = data.vipUpgrade === void 0 || data.vipUpgrade === null ? null : asRow(data.vipUpgrade, "充值结算回执不完整");
	if (vip && (!Number.isInteger(vip.oldLevel) || !Number.isInteger(vip.newLevel))) throw new Error("充值结算回执不完整");
	const spiritVein = data.spiritVein === void 0 || data.spiritVein === null ? void 0 : asRow(data.spiritVein, "灵脉租契回执不完整");
	const daily = data.dailyTreasurePack === void 0 || data.dailyTreasurePack === null ? void 0 : asRow(data.dailyTreasurePack, "每日礼包回执不完整");
	const fishing = data.fishingPack === void 0 || data.fishingPack === null ? void 0 : asRow(data.fishingPack, "垂钓礼包回执不完整");
	let fishingPack;
	if (fishing) {
		if (typeof fishing.sku !== "string" || typeof fishing.name !== "string" || fishing.orderNo !== data.orderNo || !Number.isSafeInteger(fishing.coinGrant) || Number(fishing.coinGrant) < 0 || !Array.isArray(fishing.rodIds) || fishing.rodIds.some((id) => typeof id !== "string" || !/^[A-Za-z0-9_.:-]{1,40}$/.test(id)) || !Array.isArray(fishing.items)) throw new Error("垂钓礼包回执不完整");
		const items = fishing.items.map((value) => {
			const item = asRow(value, "垂钓礼包到账物资不完整");
			if (typeof item.key !== "string" || typeof item.name !== "string" || !Number.isSafeInteger(item.itemId) || Number(item.itemId) < 1 || !Number.isSafeInteger(item.quantity) || Number(item.quantity) < 1 || !Number.isSafeInteger(item.held) || Number(item.held) < 0) throw new Error("垂钓礼包到账物资不完整");
			return {
				key: item.key,
				itemId: item.itemId,
				quantity: item.quantity,
				name: item.name,
				held: item.held
			};
		});
		fishingPack = {
			sku: fishing.sku,
			name: fishing.name,
			orderNo: fishing.orderNo,
			rodIds: fishing.rodIds,
			coinGrant: fishing.coinGrant,
			items
		};
	}
	if (daily && (![
		"small",
		"medium",
		"large",
		"all"
	].includes(String(daily.sku)) || typeof daily.businessDate !== "string" || !Number.isFinite(Date.parse(daily.businessDate)) || daily.pillBoxes !== void 0 && (!Number.isSafeInteger(daily.pillBoxes) || Number(daily.pillBoxes) < 0) || !Number.isSafeInteger(daily.treasureMaps) || Number(daily.treasureMaps) < 0 || !Array.isArray(daily.fragments))) throw new Error("每日礼包回执不完整");
	const fragments = daily ? daily.fragments.map((value) => {
		const f = asRow(value, "每日礼包赠片回执不完整");
		if (!Number.isSafeInteger(f.treasureId) || typeof f.name !== "string" || !Number.isSafeInteger(f.rarity) || Number(f.rarity) < 4 || Number(f.rarity) > 6 || !Number.isSafeInteger(f.quantity) || Number(f.quantity) < 1) throw new Error("每日礼包赠片回执不完整");
		return {
			treasureId: f.treasureId,
			name: f.name,
			rarity: f.rarity,
			quantity: f.quantity
		};
	}) : [];
	if (spiritVein && (!Number.isSafeInteger(spiritVein.days) || Number(spiritVein.days) <= 0 || !Number.isSafeInteger(spiritVein.dailyCrystal) || Number(spiritVein.dailyCrystal) <= 0 || typeof spiritVein.startDate !== "string" || !Number.isFinite(Date.parse(spiritVein.startDate)) || typeof spiritVein.endDate !== "string" || !Number.isFinite(Date.parse(spiritVein.endDate)))) throw new Error("灵脉租契回执不完整");
	return {
		orderNo: data.orderNo,
		packageRewards: {
			spiritMilk: rewards.spiritMilk,
			spiritStone: rewards.spiritStone,
			spiritCrystal: rewards.spiritCrystal,
			items: rewards.items,
			equipments: rewards.equipments,
			skills: rewards.skills
		},
		bonusSpiritMilk: data.bonusSpiritMilk,
		vipUpgrade: vip ? {
			oldLevel: vip.oldLevel,
			newLevel: vip.newLevel
		} : null,
		newcomerDayGranted: Number.isInteger(data.newcomerDayGranted) ? data.newcomerDayGranted : null,
		monthCardExtended: data.monthCardExtended,
		seclusionPassActivated: data.seclusionPassActivated,
		...fishingPack ? { fishingPack } : {},
		...data.periodicPack === void 0 || data.periodicPack === null ? {} : { periodicPack: parsePeriodicPackReceipt(data.periodicPack) },
		...daily ? { dailyTreasurePack: {
			sku: daily.sku,
			businessDate: daily.businessDate,
			treasureMaps: daily.treasureMaps,
			fragments,
			...daily.pillBoxes ? { pillBoxes: Number(daily.pillBoxes) } : {}
		} } : {},
		...spiritVein ? { spiritVein: {
			days: spiritVein.days,
			dailyCrystal: spiritVein.dailyCrystal,
			startDate: spiritVein.startDate,
			endDate: spiritVein.endDate
		} } : {}
	};
}
async function createBackendNormalPayment(bid, uid, packageId, request) {
	return parseBackendNormalCheckout(await requestBackend(bid, "post_players_id_payments_orders", {
		path: { id: uid },
		body: {
			kind: "package",
			packageId
		},
		...writeContext(request)
	}));
}
function parseBackendNormalCheckout(value) {
	const data = asRow(value, "支付收银台响应不完整");
	if (typeof data.payUrl !== "string" || !data.payUrl) throw new Error("支付收银台响应不完整");
	if (typeof data.packageName !== "string" || !data.packageName) throw new Error("支付收银台响应不完整");
	const paymentOrder = parsePaymentOrder(data.order);
	if (paymentOrder.status !== "PENDING") throw new Error("新建充值订单状态异常");
	const promotionTexts = data.promotionTexts;
	const rewards = data.rewards;
	if (rewards !== void 0 && (!Array.isArray(rewards) || rewards.some((line) => typeof line !== "string" || !line.trim()))) throw new CheckoutPromotionDecodeError(paymentOrder.orderNo);
	if (promotionTexts === void 0 && /^T[DP]/.test(paymentOrder.orderNo) || promotionTexts !== void 0 && (!Array.isArray(promotionTexts) || !promotionTexts.length || promotionTexts.some((line) => typeof line !== "string" || !line.trim()))) throw new CheckoutPromotionDecodeError(paymentOrder.orderNo);
	return {
		order: paymentOrder,
		payUrl: data.payUrl,
		packageName: data.packageName,
		...Array.isArray(rewards) ? { rewards } : {},
		...typeof data.couponLine === "string" && data.couponLine ? { couponLine: data.couponLine } : {},
		...promotionTexts === void 0 ? {} : { promotionTexts }
	};
}
function parseRobotSponsorPaymentState(value) {
	const data = asRow(value, "赞助支付状态响应不完整");
	const paymentOrder = parsePaymentOrder(data.order);
	if (typeof data.timedOut !== "boolean" || data.timedOut && typeof data.cancelled !== "boolean") throw new Error("赞助支付状态响应不完整");
	return {
		order: paymentOrder,
		timedOut: data.timedOut
	};
}

//#endregion
export { CheckoutPromotionDecodeError, cancelBackendSponsorPayment, createBackendNormalPayment, createBackendSponsorPayment, getBackendNormalPaymentSettlement, getBackendSponsorPayment, parseBackendNormalCheckout, parseBackendNormalPaymentSettlement, parseBackendSponsorCheckout, parsePaymentOrder, parseRobotSponsorPaymentState };