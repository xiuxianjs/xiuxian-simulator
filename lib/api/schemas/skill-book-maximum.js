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
	if (row.antiCritRate !== void 0) {
		if (typeof row.antiCritRate !== "number" || !Number.isFinite(row.antiCritRate)) return;
		maximum.antiCritRate = row.antiCritRate;
	}
	if (row.critDamageImmunity !== void 0) {
		if (typeof row.critDamageImmunity !== "number" || !Number.isFinite(row.critDamageImmunity)) return;
		maximum.critDamageImmunity = row.critDamageImmunity;
	}
	return maximum;
}

//#endregion
export { parseSkillBookMaximum };