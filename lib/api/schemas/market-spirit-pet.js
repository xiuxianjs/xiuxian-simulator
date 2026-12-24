import { number, record, text } from "./ranking-values.js";

//#region src/api/schemas/market-spirit-pet.ts
function readMarketSpiritPet(value) {
	const row = record(value);
	const expiresAt = text(row.expiresAt);
	const bloodline = number(row.bloodline);
	if (!Number.isFinite(Date.parse(expiresAt)) || bloodline < 1 || bloodline > 5 || typeof row.ancestral !== "boolean") throw new Error("灵宠交易信息不完整");
	return {
		coTalent: typeof row.coTalent === "string" ? row.coTalent : void 0,
		species: text(row.species),
		naturalTalent: row.naturalTalent,
		realmLevel: number(row.realmLevel),
		realmName: row.realmName === void 0 ? void 0 : text(row.realmName),
		cultivation: number(row.cultivation),
		bloodline,
		bloodlineRefinement: typeof row.bloodlineRefinement === "number" ? number(row.bloodlineRefinement) : typeof row.godRank === "number" ? Math.min(4, number(row.godRank)) : 0,
		ancestral: row.ancestral,
		expiresAt
	};
}

//#endregion
export { readMarketSpiritPet };