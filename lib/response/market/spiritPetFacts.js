import { naturalTalentLine, spiritPetBloodlineFacts } from "../spiritPet/statPresentation.js";

//#region src/response/market/spiritPetFacts.ts
function marketRemainingTime(expiresAt) {
	const expires = Date.parse(expiresAt);
	if (!Number.isFinite(expires)) return "时间未知";
	const seconds = Math.max(0, Math.ceil((expires - Date.now()) / 1e3));
	if (seconds >= 86400) return `${Math.floor(seconds / 86400)} 天 ${Math.floor(seconds % 86400 / 3600)} 小时`;
	if (seconds >= 3600) return `${Math.floor(seconds / 3600)} 小时 ${Math.floor(seconds % 3600 / 60)} 分钟`;
	if (seconds >= 60) return `${Math.floor(seconds / 60)} 分钟 ${seconds % 60} 秒`;
	return `${seconds} 秒`;
}
function marketSpiritPetLines(pet, summary = false) {
	return [
		`境界：${pet.realmName ?? `境界 ${pet.realmLevel}`}${summary ? "" : ` · 修为 ${pet.cultivation}`}`,
		...spiritPetBloodlineFacts(pet.bloodline, pet.bloodlineRefinement),
		...summary ? [] : [naturalTalentLine(pet.naturalTalent)],
		...pet.coTalent ? [`共斗天赋：${pet.coTalent}`] : [],
		`剩余寿命：${marketRemainingTime(pet.expiresAt)}`
	].filter(Boolean);
}

//#endregion
export { marketRemainingTime, marketSpiritPetLines };