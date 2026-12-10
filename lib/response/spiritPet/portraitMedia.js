import { ImageCache } from "../../utils/imageCdn.js";
import { spiritPetPortraitPath } from "./portraits.js";
import { ResultCode, useMedia } from "alemonjs";
import { basename } from "node:path";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

//#region src/response/spiritPet/portraitMedia.ts
const recoveredQQPortraits = /* @__PURE__ */ new Map();
function uploadSpiritPetPortrait(context, species, bloodline) {
	const filePath = portraitFilePath(context, species, bloodline);
	return filePath ? uploadQQPortrait(context, filePath) : Promise.resolve(void 0);
}
async function uploadHomeSpiritPetPortrait(context, species, bloodline) {
	const filePath = portraitFilePath(context, species, bloodline);
	if (!filePath) return;
	const key = `${context.BotId}:${filePath}`;
	const recovered = context.BotId ? recoveredQQPortraits.get(key) : void 0;
	if (recovered && recovered.expiresAt > Date.now()) return {
		url: recovered.url,
		width: 192,
		height: 192
	};
	const cache = ImageCache.create({
		key: `home:pet:${filePath}`,
		md5Key: filePath
	});
	const cached = await cache.getURL();
	if (cached) return {
		url: cached,
		width: 192,
		height: 192
	};
	const uploaded = await uploadQQPortrait(context, filePath);
	if (uploaded) return uploaded;
	const material = await withinPortraitDeadline(() => findQQPortrait(context, basename(filePath)), 1200);
	if (material) {
		if (context.BotId) {
			const refreshAt = Date.now() + 3e5;
			recoveredQQPortraits.set(key, {
				url: material.reference,
				expiresAt: Math.min(material.expiration?.expiresAt ?? refreshAt, refreshAt)
			});
		}
		return {
			url: material.reference,
			width: 192,
			height: 192
		};
	}
	const url = await withinPortraitDeadline(() => cache.getOrCreate(async () => cache.uploadImage({ img: await readFile(filePath) })), 2500);
	if (url) return {
		url,
		width: 192,
		height: 192
	};
}
async function findQQPortrait(context, fileName) {
	const [media] = useMedia(context);
	let cursor;
	for (let page = 0; page < 10; page++) {
		const result = await media.list({
			usage: "markdown",
			cursor
		});
		if (result.code !== ResultCode.Ok || !result.data) return;
		const match = result.data.Items.find((item) => item.name === fileName && item.reference.startsWith("qqbot-media://image/v1/") && (item.expiration?.expiresAt === void 0 || item.expiration.expiresAt > Date.now()));
		if (match) return match;
		if (!result.data.NextCursor || result.data.NextCursor === cursor) return;
		cursor = result.data.NextCursor;
	}
}
function portraitFilePath(context, species, bloodline) {
	const portrait = context.Platform === "qq-bot" ? spiritPetPortraitPath(species, bloodline) : void 0;
	if (portrait) return portrait.startsWith("file:") ? fileURLToPath(portrait) : portrait;
}
async function uploadQQPortrait(context, filePath) {
	const uploaded = await withinPortraitDeadline(() => {
		const [media] = useMedia(context);
		return media.upload({
			type: "image",
			usage: "markdown",
			filePath,
			name: basename(filePath)
		});
	}, 1200);
	if (uploaded?.code === ResultCode.Ok && uploaded.data?.reference?.startsWith("qqbot-media://image/v1/")) return {
		url: uploaded.data.reference,
		width: 192,
		height: 192
	};
}
async function withinPortraitDeadline(operation, timeoutMs) {
	let timer;
	try {
		return await Promise.race([operation(), new Promise((resolve) => {
			timer = setTimeout(() => resolve(void 0), timeoutMs);
		})]);
	} catch {} finally {
		clearTimeout(timer);
	}
}

//#endregion
export { uploadHomeSpiritPetPortrait, uploadSpiritPetPortrait };