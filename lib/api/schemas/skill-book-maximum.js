//#region src/api/schemas/skill-book-maximum.ts
const maximumKeys = [
	"physicalAttack",
	"magicAttack",
	"physicalDefense",
	"magicDefense",
	"hp",
	"physicalAttackPercent",
	"magicAttackPercent",
	"physicalDefensePercent",
	"magicDefensePercent",
	"hpPercent",
	"speed",
	"critRate",
	"critDamage"
];
function parseSkillBookMaximum(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) return;
	const row = value;
	if (maximumKeys.some((key) => typeof row[key] !== "number" || !Number.isFinite(row[key]))) return;
	const maximum = Object.fromEntries(maximumKeys.map((key) => [key, row[key]]));
	const { speedPercent } = row;
	if (speedPercent !== void 0) {
		if (typeof speedPercent !== "number" || !Number.isFinite(speedPercent)) return;
		maximum.speedPercent = speedPercent;
	}
	for (const key of [
		"antiCritRate",
		"critDamageImmunity",
		"hitRate",
		"dodgeRate"
	]) {
		const value = row[key];
		if (value !== void 0) {
			if (typeof value !== "number" || !Number.isFinite(value)) return;
			maximum[key] = value;
		}
	}
	return maximum;
}

//#endregion
export { parseSkillBookMaximum };