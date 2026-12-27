import { repeatPresentationHeaders } from "./repeat-presentation.js";
import { requestBackend, writeContext } from "./client.js";

//#region src/api/bot/realm-breakthrough.ts
/** 服务端指令是可选字段；旧服务端不返回时保持缺失，不做回落或推断。 */
function optionalCommand(value) {
	if (typeof value !== "string") return;
	const command = value.trim();
	return command.length > 0 ? command : void 0;
}
function record(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("突破接口返回不完整，请更新服务端后重试");
	return value;
}
function finite(value) {
	return typeof value === "number" && Number.isFinite(value);
}
async function performBackendRealmBreakthrough(bid, uid, request) {
	if (!bid?.trim() || !Number.isSafeInteger(uid) || uid <= 0) throw new Error("突破操作参数无效");
	return parseRealmBreakthrough(record(await requestBackend(bid, "post_players_id_realm_breakthrough", {
		path: { id: uid },
		headers: repeatPresentationHeaders("突破"),
		...writeContext(request)
	})));
}
function parseRealmBreakthrough(value) {
	const data = record(value);
	const realm = record(data.newRealm);
	const unlockedRecipes = data.unlockedRecipes === void 0 ? [] : data.unlockedRecipes;
	const newStageName = data.newStageName === void 0 && data.isNewStage === false ? "" : data.newStageName;
	const unlockedFeatures = Array.isArray(data.unlockedFeatures) ? data.unlockedFeatures.filter((value) => value && typeof value === "object" && typeof value.name === "string").map((value) => {
		const feature = value;
		const command = optionalCommand(feature.command);
		const normalized = {
			id: feature.id,
			name: feature.name,
			entries: feature.entries
		};
		return command === void 0 ? normalized : {
			...normalized,
			command
		};
	}) : [];
	if (typeof data.message !== "string" || typeof realm.name !== "string" || ![
		"level",
		"spiritualPower",
		"speed",
		"magicAttack",
		"physicalAttack",
		"magicDefense",
		"physicalDefense",
		"experienceLimit"
	].every((key) => finite(realm[key])) || !Array.isArray(unlockedRecipes) || !unlockedRecipes.every((value) => typeof value === "string") || typeof data.isNewStage !== "boolean" || typeof newStageName !== "string" || !Array.isArray(data.masterStageMessages) || !data.masterStageMessages.every((value) => typeof value === "string")) throw new Error("突破接口返回不完整，请更新服务端后重试");
	return {
		newRealm: realm,
		message: data.message,
		unlockedRecipes,
		isNewStage: data.isNewStage,
		newStageName,
		masterStageMessages: data.masterStageMessages,
		unlockedFeatures
	};
}

//#endregion
export { parseRealmBreakthrough, performBackendRealmBreakthrough };