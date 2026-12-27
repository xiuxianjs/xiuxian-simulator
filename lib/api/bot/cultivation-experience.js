//#region src/api/bot/cultivation-experience.ts
function parseCultivationExperience(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("修为明细不完整");
	const { baseExperience, bonusExperience, totalExperience } = value;
	if (!Number.isSafeInteger(baseExperience) || !Number.isSafeInteger(bonusExperience) || !Number.isSafeInteger(totalExperience) || baseExperience < 0 || bonusExperience < 0 || baseExperience + bonusExperience !== totalExperience) throw new Error("修为明细不完整");
	return {
		baseExperience,
		bonusExperience,
		totalExperience
	};
}

//#endregion
export { parseCultivationExperience };