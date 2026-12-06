import { buildBubble } from "../presentation/bubble.js";
import "../presentation/index.js";
import { uploadSpiritPetPortrait } from "./portraitMedia.js";

//#region src/response/spiritPet/encounterCard.ts
async function spiritPetEncounterCard(event, card, isPrivate) {
	const image = await uploadSpiritPetPortrait(event, card.species, card.bloodline, card.animate ? "animated" : "static");
	const bloodline = [
		"",
		"凡",
		"灵",
		"珍",
		"奇",
		"神"
	][card.bloodline] || "未知";
	return buildBubble({
		isPrivate,
		bid: event.UserId,
		bar: false,
		title: card.title,
		image,
		sections: [{
			title: card.name,
			id: card.id,
			lines: [...card.lines, `先天血脉：${bloodline}`]
		}],
		keyboard: card.choices.length ? [card.choices] : void 0,
		footer: card.footer
	});
}

//#endregion
export { spiritPetEncounterCard };