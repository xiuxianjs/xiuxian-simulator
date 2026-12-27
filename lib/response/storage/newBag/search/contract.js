import { isSearchReference } from "../../../../utils/searchReference.js";
import { CATEGORY_NAMES } from "../../../../constants/newStorage.js";

//#region src/response/storage/newBag/search/contract.ts
const categories = {
	...CATEGORY_NAMES,
	fish: "渔获"
};
const searchUnavailable = "储物袋搜索暂不可用，请稍后重试";
function parseStorageSearch(value) {
	const isObject = (data) => typeof data === "object" && data !== null && !Array.isArray(data);
	const isCount = (data) => typeof data === "number" && Number.isSafeInteger(data) && data >= 0;
	const isItem = (item) => isObject(item) && typeof item.name === "string" && item.name.length > 0 && typeof item.category === "string" && Object.hasOwn(categories, item.category) && typeof item.subtype === "string" && isCount(item.quantity) && item.quantity > 0 && isCount(item.id) && (item.category === "fish" ? typeof item.speciesId === "string" && /^[a-z0-9_-]+$/i.test(item.speciesId) : item.id > 0);
	if (!isObject(value) || !Array.isArray(value.items) || value.items.length > 5 || !value.items.every(isItem) || !isCount(value.page) || value.page < 1 || !isCount(value.totalPages) || value.totalPages < value.page || !isCount(value.total)) throw new Error(searchUnavailable);
	const { items, page, totalPages, total, searchReference } = value;
	return {
		items,
		page,
		totalPages,
		total,
		searchReference: isSearchReference(searchReference) ? searchReference : void 0
	};
}

//#endregion
export { categories, parseStorageSearch, searchUnavailable };