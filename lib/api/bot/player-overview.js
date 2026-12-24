import { getEventAccessFacts } from "./access-facts.js";
import { requestBackend } from "./client.js";
import { centerBalanceKeys } from "../schemas/player-overview.js";
import { validatePlayerProfile } from "./player-profile-query.js";
import { validateHomeNotifications } from "./home-notification-queries.js";
import { validatePlayerPreferences } from "./player-preferences-queries.js";
import { parsePresentationAccess } from "./tianshu-content.js";
import { validateGroupSubscription } from "./group-subscription-queries.js";
import { getCurrentEvent } from "alemonjs";

//#region src/api/bot/player-overview.ts
async function getBackendHomeOverview(bid, uid, request) {
	const facts = getEventAccessFacts(getCurrentEvent(), bid, uid);
	if (facts?.homeOverview !== void 0) try {
		return validateHomeOverview(facts.homeOverview, uid);
	} catch {}
	const receipt = facts?.resourceSettlement;
	return validateHomeOverview(await requestBackend(bid, "post_players_id_home_overview", {
		path: { id: uid },
		requestId: request?.requestId,
		...receipt ? { headers: { "X-Command-Resource-Receipt": receipt } } : {}
	}), uid);
}
function validateHomeOverview(data, uid) {
	const profile = validatePlayerProfile(data.profile);
	if (uid !== void 0 && profile.found && profile.user?.id !== uid) throw new Error("主页资料身份不匹配");
	const notifications = validateHomeNotifications(data.notifications);
	const atmosphere = data.atmosphere;
	if (profile.found && (!atmosphere || atmosphere.text !== null && typeof atmosphere.text !== "string" || ![
		"absence",
		"ambience",
		"none"
	].includes(atmosphere.kind) || atmosphere.kind === "none" !== (atmosphere.text === null))) throw new Error("主页氛围响应不完整");
	if (data.guildName !== void 0 && data.guildName !== null && typeof data.guildName !== "string") throw new Error("主页宗门响应不完整");
	const centerHighlights = {};
	const highlights = data.centerHighlights;
	if (profile.found && highlights) {
		for (const key of [
			"cultivationDays",
			"serverRank",
			"realmRank",
			"towerLayer",
			"achievements",
			"companionDays"
		]) {
			const value = highlights[key];
			if (typeof value === "number" && Number.isSafeInteger(value) && (value > 0 || key === "achievements" && value === 0)) centerHighlights[key] = value;
		}
		for (const key of ["guildRole", "companion"]) {
			const value = highlights[key];
			if (typeof value === "string" && value.trim() && !/[\r\n]/.test(value)) centerHighlights[key] = value.trim();
		}
	}
	const centerBalances = {};
	if (profile.found && data.centerBalances) for (const key of centerBalanceKeys) {
		const value = data.centerBalances[key];
		if (typeof value === "string" && /^-?\d{1,19}$/.test(value)) centerBalances[key] = value;
	}
	const guildId = data.guildId;
	const bodyTrainingRealm = data.bodyTrainingRealm;
	const vitality = data.cultivationVitality;
	const safeVitality = vitality && Number.isSafeInteger(vitality.balance) && Number.isSafeInteger(vitality.cap) && vitality.cap > 0 && vitality.balance >= 0 ? vitality : void 0;
	const features = profile.found ? parsePresentationAccess(data.presentationAccess) : void 0;
	const pet = data.spiritPetPortrait;
	const details = pet?.details;
	const petDetails = typeof details?.name === "string" && /^[\p{L}\p{N}]{1,10}$/u.test(details.name) ? {
		name: details.name,
		...typeof details.enhancement === "number" && Number.isSafeInteger(details.enhancement) && details.enhancement >= 0 ? { enhancement: details.enhancement } : {},
		...typeof details.realm === "string" && details.realm.trim() ? { realm: details.realm } : {},
		...typeof details.power === "number" && Number.isSafeInteger(details.power) && details.power >= 0 ? { power: details.power } : {}
	} : void 0;
	const spiritPetPortrait = profile.found && typeof pet?.species === "string" && pet.species && Number.isInteger(pet.bloodline) && pet.bloodline >= 1 && pet.bloodline <= 5 ? {
		species: pet.species,
		bloodline: pet.bloodline,
		...petDetails ? { details: petDetails } : {}
	} : void 0;
	return {
		profile,
		...Object.keys(centerHighlights).length ? { centerHighlights } : {},
		...Object.keys(centerBalances).length ? { centerBalances } : {},
		...spiritPetPortrait ? { spiritPetPortrait } : {},
		...profile.found && safeVitality ? { cultivationVitality: {
			...safeVitality,
			recoverText: safeVitality.balance === safeVitality.cap && safeVitality.recoverText === "(0hMax)" ? "" : safeVitality.recoverText
		} } : {},
		notifications,
		atmosphere,
		...profile.found && typeof bodyTrainingRealm === "string" && bodyTrainingRealm.trim() ? { bodyTrainingRealm } : {},
		...features ? { presentationAccess: {
			gateVersion: 1,
			features
		} } : {},
		...data.guildName !== void 0 ? { guildName: data.guildName } : {},
		...typeof guildId === "number" && Number.isSafeInteger(guildId) && guildId > 0 ? { guildId } : {}
	};
}
async function getBackendSettingsOverview(bid, uid, includeGroup) {
	if (!bid) throw new Error("查询缺少平台身份");
	return validateSettingsOverview(await requestBackend(bid, "get_players_id_settings_overview", {
		path: { id: uid },
		query: { includeGroup }
	}));
}
function validateSettingsOverview(data) {
	if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("设置数据不完整");
	const row = data;
	return {
		preferences: validatePlayerPreferences(row.preferences),
		subscription: validateGroupSubscription(row.subscription)
	};
}

//#endregion
export { getBackendHomeOverview, getBackendSettingsOverview, validateHomeOverview, validateSettingsOverview };