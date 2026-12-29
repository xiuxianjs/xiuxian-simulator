import { exactInteger } from "../core/exact-json.js";
import { requestBackend } from "./client.js";
import { number, record, text } from "../schemas/ranking-values.js";

//#region src/api/bot/realm-ranking-queries.ts
async function getBackendRealmRanking(bid, uid, regional = false) {
	if (!bid) throw new Error("查询缺少平台身份");
	return parseBackendRealmRanking(await requestBackend(bid, regional ? "get_players_id_realm_region_leaderboard" : "get_players_id_realm_leaderboard", { path: { id: uid } }));
}
function parseBackendRealmRanking(data) {
	const result = record(data);
	if (typeof result.canUseFifthLayerFeature !== "boolean" || typeof result.canUseSpar !== "boolean") throw new Error("查询接口缺少境界资格");
	if (!Array.isArray(result.list)) throw new Error("查询接口缺少列表");
	const entry = (value) => ({
		...realmEntry(value),
		realmLevel: number(record(value).realmLevel)
	});
	if (!Array.isArray(result.nearby)) throw new Error("查询接口缺少附近排名");
	return {
		canUseFifthLayerFeature: result.canUseFifthLayerFeature,
		canUseSpar: result.canUseSpar,
		realmName: result.realmName === null ? null : text(result.realmName),
		region: result.region === null ? null : text(result.region),
		list: result.list.map(entry),
		self: result.self === null ? null : entry(result.self),
		nearby: result.nearby.map(entry)
	};
}
function parseRobotRealmRanking(data) {
	const result = parseBackendRealmRanking(data);
	if (!result.canUseFifthLayerFeature) throw new Error("境界排行成功响应缺少资格");
	return result;
}
function parseRobotRegionalRealmRanking(data) {
	const result = parseRobotRealmRanking(data);
	if (!result.region) throw new Error("区境界排行成功响应缺少归属区");
	return result;
}
function realmEntry(value) {
	const row = record(value);
	return {
		rank: number(row.rank),
		uid: number(row.uid),
		name: text(row.name),
		realmName: text(row.realmName),
		experience: exactInteger(row.experience)
	};
}
function parseRobotRealmPage(value, requested, regional) {
	const data = record(value);
	if (data.total === void 0) {
		const full = regional ? parseRobotRegionalRealmRanking(value) : parseRobotRealmRanking(value);
		const list = full.list.filter((row) => row.rank <= 50).slice(0, 50);
		const page = Math.min(requested, Math.max(1, Math.ceil(list.length / 10)));
		return {
			canUseSpar: full.canUseSpar,
			hasRegion: Boolean(full.region),
			page,
			total: list.length,
			self: full.self,
			items: list.slice((page - 1) * 10, page * 10)
		};
	}
	const total = number(data.total);
	const rank = data.selfRank === void 0 ? 0 : number(data.selfRank);
	const page = Math.min(requested, Math.max(1, Math.ceil(total / 10)));
	const start = (page - 1) * 10;
	if (typeof data.canUseSpar !== "boolean" || typeof data.hasRegion !== "boolean" || regional && !data.hasRegion) throw new Error("境界排行缺少资格或归属信息");
	if (total < 0 || total > 50 || rank < 0 || rank > total || !Array.isArray(data.items) || data.items.length !== Math.min(10, total - start)) throw new Error("境界排行分页数据不完整");
	const items = data.items.map(realmEntry);
	if (items.some((row, i) => row.rank !== start + i + 1)) throw new Error("境界排行名次不连续");
	return {
		canUseSpar: data.canUseSpar,
		hasRegion: data.hasRegion,
		page,
		total,
		self: rank ? { rank } : null,
		items
	};
}

//#endregion
export { getBackendRealmRanking, parseBackendRealmRanking, parseRobotRealmPage, parseRobotRealmRanking, parseRobotRegionalRealmRanking };