import { assertChannelRobotEvent, getBackendConfig } from "./config.js";

//#region src/api/bot/spirit-pet-portraits.ts
function parsePortrait(value) {
	if (!value || typeof value !== "object") return;
	const { species, bloodline, imageUrl } = value;
	if (typeof species !== "string" || !species || typeof bloodline !== "number" || !Number.isInteger(bloodline) || bloodline < 1 || bloodline > 5 || typeof imageUrl !== "string" || imageUrl.length > 2048) return;
	try {
		const url = new URL(imageUrl);
		if (url.protocol === "https:" && url.hostname && !url.username && !url.password) return {
			species,
			bloodline,
			imageUrl: url.href.replace(/[()]/g, (char) => char === "(" ? "%28" : "%29")
		};
	} catch {}
}
async function readSpiritPetPortraits(context) {
	if (context.Platform !== "qq-bot") return [];
	try {
		assertChannelRobotEvent({
			...context,
			Platform: context.Platform
		});
		const { url, apiBase, robotAuthToken, timeoutMs } = getBackendConfig();
		if (!url || !robotAuthToken) return [];
		const response = await fetch(`${url}${apiBase}/v1/robot/spirit-pet-portraits`, {
			headers: { Authorization: `Bearer ${robotAuthToken}` },
			redirect: "error",
			signal: AbortSignal.timeout(Math.min(timeoutMs, 1200))
		});
		if (response.ok) {
			const envelope = await response.json();
			if (Array.isArray(envelope?.data)) return envelope.data.map(parsePortrait).filter((portrait) => portrait !== void 0);
		}
	} catch {}
	return [];
}
function spiritPetPortraitImage(rows, species, bloodline) {
	const image = rows.find((row) => row.species === species && row.bloodline === bloodline);
	if (image) return {
		url: image.imageUrl,
		width: 192,
		height: 192
	};
}
async function readSpiritPetPortrait(context, species, bloodline) {
	if (typeof species !== "string" || !species || typeof bloodline !== "number" || !Number.isInteger(bloodline) || bloodline < 1 || bloodline > 5) return;
	return spiritPetPortraitImage(await readSpiritPetPortraits(context), species, bloodline);
}

//#endregion
export { readSpiritPetPortrait, readSpiritPetPortraits, spiritPetPortraitImage };