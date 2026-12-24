//#region src/response/storage/newBag/equipments/instance.ts
function selectedInstance(items, text) {
	const match = /\s详情\s+([1-9]\d*)\s*$/.exec(text);
	return match ? items.find((item) => String(item.id) === match[1]) ?? null : void 0;
}

//#endregion
export { selectedInstance };