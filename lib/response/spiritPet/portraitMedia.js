import { spiritPetPortraitPath } from "./portraits.js";
import { ResultCode, useMedia } from "alemonjs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";

//#region src/response/spiritPet/portraitMedia.ts
async function uploadSpiritPetPortrait(context, species, bloodline, style = "static") {
	if (context.Platform !== "qq-bot") return;
	if (style === "animated") {
		const animation = spiritPetPortraitPath(species, bloodline, "animated");
		const url = animation && await uploadPortraitFile(context, animation);
		if (url) return {
			url,
			width: 192,
			height: 166
		};
	}
	const portrait = spiritPetPortraitPath(species, bloodline);
	const url = portrait && await uploadPortraitFile(context, portrait);
	if (url) return {
		url,
		width: 192,
		height: 192
	};
}
async function uploadPortraitFile(context, portrait) {
	let timer;
	try {
		const [media] = useMedia(context);
		const filePath = portrait.startsWith("file:") ? fileURLToPath(portrait) : portrait;
		const uploaded = await Promise.race([media.upload({
			type: "image",
			usage: "markdown",
			filePath,
			name: basename(filePath)
		}), new Promise((resolve) => {
			timer = setTimeout(() => resolve(void 0), 1200);
		})]);
		if (uploaded?.code === ResultCode.Ok && uploaded.data?.reference?.startsWith("qqbot-media://image/v1/")) return uploaded.data.reference;
	} catch {} finally {
		clearTimeout(timer);
	}
}

//#endregion
export { uploadSpiritPetPortrait };