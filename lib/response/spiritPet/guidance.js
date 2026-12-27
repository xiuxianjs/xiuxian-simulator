import { record } from "../../api/schemas/ranking-values.js";

//#region src/response/spiritPet/guidance.ts
const petDungeonList = {
	label: "查看秘境",
	command: "/查看秘境"
};
const petEventList = {
	label: "秘境灵宠事件",
	command: "/秘境灵宠事件"
};
const petOwnerRealm = {
	label: "我的境界",
	command: "/我的境界"
};
const ownedPetList = {
	label: "查看全部灵宠",
	command: "/我的灵宠"
};
function firstPetGuidance() {
	return {
		lines: ["状态：你还没有灵宠", "建议：打开秘境详情查看灵宠掉落。扫荡命中后，可在 30 分钟内收取。"],
		actions: [petDungeonList, petEventList]
	};
}
function petAvailability(value) {
	if (!value || typeof value !== "object") return;
	const { pending, entered, listed } = record(value);
	return typeof pending === "boolean" && typeof entered === "boolean" && typeof listed === "boolean" ? {
		pending,
		entered,
		listed
	} : void 0;
}

//#endregion
export { firstPetGuidance, ownedPetList, petAvailability, petDungeonList, petEventList, petOwnerRealm };