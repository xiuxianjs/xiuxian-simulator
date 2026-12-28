import { quantityText, rewardTierLine } from "../presentation/format.js";

//#region src/response/storyline/chestLine.ts
function chestLine(chest) {
	return rewardTierLine(chest.claimed ? "claimed" : chest.unlocked ? "claimable" : "locked", `${chest.requiredStars}星`, quantityText("灵晶", chest.reward));
}

//#endregion
export { chestLine };