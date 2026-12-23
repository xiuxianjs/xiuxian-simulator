//#region src/response/presentation/cultivation-experience.ts
function cultivationExperienceLines(experience, prefix = "") {
	return [
		`${prefix}基础修为：${experience.baseExperience}`,
		`${prefix}加成修为：${experience.bonusExperience}`,
		`${prefix}累计修为：${experience.totalExperience}`
	];
}

//#endregion
export { cultivationExperienceLines };