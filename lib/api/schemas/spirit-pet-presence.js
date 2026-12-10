//#region src/api/schemas/spirit-pet-presence.ts
function parseSpiritPetPresence(value) {
	if (typeof value !== "object" || value === null) return;
	const { name, species, bloodline, realm, status, remainingSeconds } = value;
	if (typeof name !== "string" || !name || typeof species !== "string" || typeof realm !== "string" || typeof bloodline !== "number" || !Number.isInteger(bloodline) || bloodline < 1 || bloodline > 5) return;
	return {
		name,
		species,
		bloodline,
		realm,
		...typeof status === "string" ? { status } : {},
		...typeof remainingSeconds === "number" && Number.isSafeInteger(remainingSeconds) && remainingSeconds >= 0 ? { remainingSeconds } : {}
	};
}

//#endregion
export { parseSpiritPetPresence };