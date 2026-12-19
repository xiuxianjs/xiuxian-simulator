//#region src/response/storage/newBag/giftState.ts
function giftStateLines(state) {
	if (state === "bound") return ["状态：受赠绑定 · 不可转赠或上架"];
	return state === "purchased" ? ["来源：道晶购入 · 赠送后绑定"] : [];
}

//#endregion
export { giftStateLines };