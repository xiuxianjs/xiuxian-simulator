import { isMarketSearchReference } from "../../utils/searchReference.js";
import { readMarketSpiritPet } from "../schemas/market-spirit-pet.js";

//#region src/api/bot/market-bubble-query.ts
const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isInteger = (value) => typeof value === "number" && Number.isSafeInteger(value);
const isText = (value) => typeof value === "string";
const invalid = () => /* @__PURE__ */ new Error("珍宝楼浏览响应不完整");
function readItem(value) {
	if (!isRecord(value)) throw invalid();
	const { listingId, sellerName, itemCategory, itemCategoryLabel, templateItemId, itemName, quantity, unitPriceAmount, currencyName, canPurchase, upgradeHint, weightG, fishRealm, spiritPet } = value;
	const attributeText = value.attributeText ?? (isRecord(value.attributeView) ? value.attributeView.attrText : void 0);
	if (!isInteger(listingId) || !isInteger(quantity) || !isInteger(unitPriceAmount) || !isText(sellerName) || !isText(itemCategory) || !isText(itemCategoryLabel) || !isText(itemName) || !isText(currencyName) || typeof canPurchase !== "boolean" || templateItemId !== void 0 && templateItemId !== null && !isInteger(templateItemId) || attributeText !== void 0 && attributeText !== null && !isText(attributeText) || upgradeHint !== void 0 && !isText(upgradeHint) || weightG !== void 0 && !isInteger(weightG) || fishRealm !== void 0 && !isInteger(fishRealm)) throw invalid();
	return {
		listingId,
		sellerName,
		itemCategory,
		itemCategoryLabel,
		templateItemId: templateItemId ?? void 0,
		itemName,
		quantity,
		unitPriceAmount,
		currencyName,
		canPurchase,
		purchaseUnavailableReason: isText(value.purchaseUnavailableReason) ? value.purchaseUnavailableReason : void 0,
		attributeText: attributeText ?? void 0,
		upgradeHint,
		weightG,
		fishRealm,
		spiritPet: spiritPet === void 0 ? void 0 : readMarketSpiritPet(spiritPet)
	};
}
function parseMarketBubble(value, expected) {
	if (!isRecord(value) || value.view !== expected) throw invalid();
	const { spiritsCrystal, quota, pagination, items, searchReference } = value;
	if (expected === "guide") {
		if (spiritsCrystal !== null && !isInteger(spiritsCrystal)) throw invalid();
		return {
			view: "guide",
			spiritsCrystal
		};
	}
	if (!isInteger(spiritsCrystal) || !isRecord(quota) || !isRecord(pagination) || !Array.isArray(items) || !isInteger(quota.dailyLimit) || !isInteger(quota.dailyUsed) || !isInteger(quota.remaining) || !isInteger(pagination.currentPage) || !isInteger(pagination.totalPages) || !isInteger(pagination.total)) throw invalid();
	return {
		view: "browse",
		spiritsCrystal,
		quota: {
			dailyLimit: quota.dailyLimit,
			dailyUsed: quota.dailyUsed,
			remaining: quota.remaining
		},
		pagination: {
			currentPage: pagination.currentPage,
			totalPages: pagination.totalPages,
			total: pagination.total
		},
		searchReference: isMarketSearchReference(searchReference) ? searchReference : void 0,
		items: items.map(readItem)
	};
}

//#endregion
export { parseMarketBubble };