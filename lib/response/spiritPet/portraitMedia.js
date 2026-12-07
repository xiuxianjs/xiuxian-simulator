import { spiritPetPortraitPath } from "./portraits.js";
import { ResultCode, useMedia } from "alemonjs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";

//#region src/response/spiritPet/portraitMedia.ts
async function uploadSpiritPetPortrait(context, species, bloodline) {
	const portrait = context.Platform === "qq-bot" ? spiritPetPortraitPath(species, bloodline) : void 0;
	if (!portrait) return;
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
		if (uploaded?.code === ResultCode.Ok && uploaded.data?.reference?.startsWith("qqbot-media://image/v1/")) return {
			url: uploaded.data.reference,
			width: 192,
			height: 192
		};
	} catch {} finally {
		clearTimeout(timer);
	}
}

//#endregion
export { uploadSpiritPetPortrait };