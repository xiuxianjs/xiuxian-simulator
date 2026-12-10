import _lvy_asset_31_default from "../../_virtual/_lvy-asset_31.js";
import _lvy_asset_22_default from "../../_virtual/_lvy-asset_22.js";
import _lvy_asset_27_default from "../../_virtual/_lvy-asset_27.js";
import _lvy_asset_15_default from "../../_virtual/_lvy-asset_15.js";
import _lvy_asset_8_default from "../../_virtual/_lvy-asset_8.js";
import _lvy_asset_23_default from "../../_virtual/_lvy-asset_23.js";
import _lvy_asset_11_default from "../../_virtual/_lvy-asset_11.js";
import _lvy_asset_20_default from "../../_virtual/_lvy-asset_20.js";
import _lvy_asset_18_default from "../../_virtual/_lvy-asset_18.js";
import _lvy_asset_24_default from "../../_virtual/_lvy-asset_24.js";
import _lvy_asset_13_default from "../../_virtual/_lvy-asset_13.js";
import _lvy_asset_14_default from "../../_virtual/_lvy-asset_14.js";
import _lvy_asset_6_default from "../../_virtual/_lvy-asset_6.js";
import _lvy_asset_25_default from "../../_virtual/_lvy-asset_25.js";
import _lvy_asset_19_default from "../../_virtual/_lvy-asset_19.js";
import _lvy_asset_26_default from "../../_virtual/_lvy-asset_26.js";
import _lvy_asset_21_default from "../../_virtual/_lvy-asset_21.js";
import _lvy_asset_28_default from "../../_virtual/_lvy-asset_28.js";
import _lvy_asset_17_default from "../../_virtual/_lvy-asset_17.js";
import _lvy_asset_2_default from "../../_virtual/_lvy-asset_2.js";
import _lvy_asset_12_default from "../../_virtual/_lvy-asset_12.js";
import _lvy_asset_3_default from "../../_virtual/_lvy-asset_3.js";
import _lvy_asset_4_default from "../../_virtual/_lvy-asset_4.js";
import _lvy_asset_29_default from "../../_virtual/_lvy-asset_29.js";
import _lvy_asset_30_default from "../../_virtual/_lvy-asset_30.js";

//#region src/response/spiritPet/portraits.ts
const portraits = /* @__PURE__ */ new Map([
	["wandudiao", [
		_lvy_asset_31_default,
		_lvy_asset_22_default,
		_lvy_asset_27_default,
		_lvy_asset_15_default,
		_lvy_asset_8_default
	]],
	["jinjialu", [
		_lvy_asset_23_default,
		_lvy_asset_11_default,
		_lvy_asset_20_default,
		_lvy_asset_18_default,
		_lvy_asset_24_default
	]],
	["mingyuya", [
		_lvy_asset_13_default,
		_lvy_asset_14_default,
		_lvy_asset_6_default,
		_lvy_asset_25_default,
		_lvy_asset_19_default
	]],
	["qingyuying", [
		_lvy_asset_26_default,
		_lvy_asset_21_default,
		_lvy_asset_28_default,
		_lvy_asset_17_default,
		_lvy_asset_2_default
	]],
	["diyuanyanyuan", [
		_lvy_asset_12_default,
		_lvy_asset_3_default,
		_lvy_asset_4_default,
		_lvy_asset_29_default,
		_lvy_asset_30_default
	]]
]);
function spiritPetPortraitPath(species, bloodline) {
	if (typeof species !== "string" || typeof bloodline !== "number" || !Number.isInteger(bloodline) || bloodline < 1 || bloodline > 5) return;
	return portraits.get(species)?.[bloodline - 1];
}

//#endregion
export { spiritPetPortraitPath };