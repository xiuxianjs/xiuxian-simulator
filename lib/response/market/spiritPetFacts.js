//#region src/response/market/spiritPetFacts.ts
const bloodlines = [
	"",
	"凡",
	"灵",
	"珍",
	"奇",
	"神"
];
function marketRemainingTime(expiresAt) {
	const expires = Date.parse(expiresAt);
	if (!Number.isFinite(expires)) return "时间未知";
	const seconds = Math.max(0, Math.ceil((expires - Date.now()) / 1e3));
	if (seconds >= 86400) return `${Math.floor(seconds / 86400)} 天 ${Math.floor(seconds % 86400 / 3600)} 小时`;
	if (seconds >= 3600) return `${Math.floor(seconds / 3600)} 小时 ${Math.floor(seconds % 3600 / 60)} 分钟`;
	if (seconds >= 60) return `${Math.floor(seconds / 60)} 分钟 ${seconds % 60} 秒`;
	return `${seconds} 秒`;
}
function marketSpiritPetLines(pet) {
	const bloodline = bloodlines[pet.bloodline];
	const rank = pet.bloodline === 5 ? ` · 神阶 ${pet.godRank}` : "";
	return [
		`境界：${pet.realmName ?? `境界 ${pet.realmLevel}`} · 修为 ${pet.cultivation}`,
		`血脉：${bloodline}${rank}${pet.ancestral ? " · 返祖" : ""}`,
		`剩余寿命：${marketRemainingTime(pet.expiresAt)}`
	];
}

//#endregion
export { marketRemainingTime, marketSpiritPetLines };