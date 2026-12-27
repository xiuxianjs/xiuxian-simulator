import { isWanhuafangEnabled } from "../../utils/appConfig.js";
import { getCommandPrefix } from "../../utils/commandPrefix.js";
import { buildBubble } from "../presentation/bubble.js";
import { mentionsRetiredFeature } from "../retiredFeatures.js";
import "../presentation/index.js";
import { parseBackendTianshuContent } from "../../api/bot/tianshu-content.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { helpRealmName, helpRealmStage } from "../help-realm.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/tianshu/res.ts
const pageSize = 6;
const directoryPageSize = 3;
const normalizeRealm = (name) => name.replace(/^练气/u, "炼气").replace(/期$/u, "");
const realmHelp = (name) => {
	const realm = helpRealmName(name);
	return realm ? [{
		label: "怎么玩",
		command: `/修仙帮助 ${realm}`
	}] : [];
};
const refiningLimits = {
	robbery: "打劫看元力、次数和目标状态",
	master: "炼气三层至化神初期可拜师，师父境界须更高。出师后不可再拜，满足出师条件即停止培养收益",
	teams: "组队看队伍与副本境界",
	"team-mail": "队伍飞信须入队",
	"battle-templates": "模板所用装备和功法须可用",
	companion: "双修、任务、赠礼和道侣商店须有道侣",
	"tongtian-tower": "通天塔受开放日期、次数和消耗限制",
	"reputation-shop": "兑换须有足够声望并满足商品条件",
	herbalist: "首次打开灵药师会开启灵田，种植需要种子和可用地块",
	"fishing-build": "开塘需 10,000 灵石",
	"guild-mining": "宗门挖矿和宗门主线须先入宗",
	alchemy: "炼丹须完成入门，并有丹方、材料和工具"
};
function refiningSections(features, currentRealm) {
	const tiers = /* @__PURE__ */ new Map();
	for (const feature of features) {
		const realm = normalizeRealm(feature.realm);
		const tier = tiers.get(realm) ?? [];
		tier.push(feature);
		tiers.set(realm, tier);
	}
	const layerNames = [
		"一",
		"二",
		"三",
		"四",
		"五",
		"六",
		"七",
		"八",
		"九",
		"十",
		"十一",
		"十二"
	].map((layer) => `炼气${layer}层`);
	const order = (realm) => layerNames.includes(realm) ? layerNames.indexOf(realm) : layerNames.length;
	return [...tiers].sort(([a], [b]) => order(a) - order(b)).map(([title, tier]) => ({
		title,
		suffix: title === currentRealm ? "· 当前境界" : void 0,
		actions: realmHelp(title),
		lines: [`玩法：${tier.map((feature) => feature.name).join("、")}`, ...tier.flatMap((feature) => {
			const conditions = feature.conditions.filter((condition) => !mentionsRetiredFeature(condition));
			const limit = refiningLimits[feature.id];
			return limit ? [limit] : conditions.map((condition) => condition.startsWith(feature.name) ? condition : feature.name + " · " + condition);
		}).reduce((lines, condition, index) => {
			if (index % 2 === 0) lines.push(`条件：${condition}`);
			else lines[lines.length - 1] += "；" + condition;
			return lines;
		}, [])]
	}));
}
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const raw = e.MessageText.trim();
	const prefix = getCommandPrefix();
	const match = (raw.startsWith(prefix) ? raw.slice(prefix.length).trimStart() : raw.replace(/^[!！/#＃]/u, "")).match(/^天书(?:\s+(\S+)(?:\s+([1-9]\d*))?)?$/u);
	if (!match) {
		next();
		return;
	}
	const [message] = useMessage$1(void 0, "navigation");
	const context = {
		isPrivate: e.isPrivate ?? false,
		bid: e.UserId
	};
	const back = {
		label: "返回天书首页",
		command: "/天书"
	};
	const myHelp = {
		label: "我的进度",
		command: "/修仙帮助"
	};
	const directory = {
		label: "境界目录",
		command: "/天书 目录"
	};
	try {
		const loaded = await runRobotBusiness(e, "tianshu.content", {}, parseBackendTianshuContent, next);
		if (loaded.handled) return;
		const content = loaded.data;
		const wanhuafangEnabled = isWanhuafangEnabled();
		const groups = [...content.featureCatalog ?? []].sort((a, b) => a.stageLevel - b.stageLevel);
		const stages = groups.filter((group) => group.stageLevel > 0);
		const currentStage = content.currentStage;
		const currentRealm = currentStage?.realmName;
		const name = match[1];
		if (!name) {
			const upcoming = content.upcoming;
			const fallback = content.currentStage?.unlocks.find((row) => !row.unlocked) ?? content.nextStage?.unlocks[0] ?? (!content.currentStage && !content.nextStage ? content.realmUnlocks.find((tier) => tier.features.some((name) => !mentionsRetiredFeature(name) && (wanhuafangEnabled || name !== "万花坊"))) : void 0);
			const realm = upcoming?.realm ?? fallback?.realm;
			const names = (upcoming?.features ?? fallback?.features ?? []).filter((feature) => !mentionsRetiredFeature(feature) && (wanhuafangEnabled || feature !== "万花坊"));
			const current = groups.find((group) => group.stageLevel === currentStage?.stageLevel);
			await message.send(buildBubble({
				...context,
				title: "天书",
				sections: [{
					title: "当前境界",
					lines: [currentRealm ? `境界：${currentRealm}` : "状态：暂无个人境界资料。"],
					actions: currentRealm ? realmHelp(currentRealm) : []
				}, {
					title: upcoming ? "下一境界解锁" : "解锁预告",
					actions: realm ? realmHelp(realm) : [],
					lines: [
						...realm ? [`境界：${realm}`] : [],
						...upcoming ? [] : realm ? ["说明：以下是最近有已知解锁的境界。"] : [],
						...names.length ? [`新增玩法：${names.join("、")}`] : [realm ? "状态：暂无新增玩法。" : "状态：暂无下一境界资料。"]
					]
				}],
				footer: [[...current ? [{
					label: "查看本境界",
					command: "/天书 " + current.stageName
				}] : [], directory], [myHelp]]
			}));
			return;
		}
		const numbered = /^[1-9]\d*$/u.test(name) && match[2] === void 0;
		const page = numbered ? Math.min(Number(name), stages.length) : Number(match[2] ?? 1);
		const realm = helpRealmName(name);
		const refiningLayer = realm && /^炼气.+层$/u.test(realm) ? realm : void 0;
		const selectedName = realm ? helpRealmStage(realm) : normalizeRealm(name);
		const selected = numbered ? stages[page - 1] : groups.find((group) => normalizeRealm(group.stageName) === selectedName);
		if (!selected) {
			const total = Math.max(1, Math.ceil(stages.length / directoryPageSize));
			const current = name === "目录" ? Math.min(page, total) : 1;
			await message.send(buildBubble({
				...context,
				title: "天书 · 境界目录",
				sections: [...name === "目录" ? [] : [{ lines: ["说明：请选择大境界，如「炼气」或「筑基」。"] }], ...stages.slice((current - 1) * directoryPageSize, current * directoryPageSize).map((group) => ({
					title: group.stageName,
					lines: currentRealm && group.stageLevel === currentStage?.stageLevel ? [`当前境界：${currentRealm}`] : [],
					actions: [{
						label: "查看解锁",
						command: "/天书 " + group.stageName
					}, ...realmHelp(group.stageName)]
				}))],
				nav: total > 1 ? {
					current,
					total,
					command: "/天书 目录 {page}"
				} : void 0,
				footer: [[{
					label: "通用",
					command: "/天书 通用"
				}], [back]]
			}));
			return;
		}
		const features = selected.features.filter((feature) => !mentionsRetiredFeature(feature.name) && (wanhuafangEnabled || feature.id !== "wanhuafang"));
		const refining = normalizeRealm(selected.stageName) === "炼气";
		const perPage = refining ? 2 : pageSize;
		const entries = refining ? refiningSections(features, currentRealm && normalizeRealm(currentRealm)) : features.map((feature) => ({
			title: feature.name,
			lines: [
				`开放境界：${feature.realm}`,
				...feature.conditions.filter((condition) => !mentionsRetiredFeature(condition)).map((condition) => `条件：${condition}`),
				...feature.conditions.length === 0 && feature.description && !mentionsRetiredFeature(feature.description) ? [`说明：${feature.description}`] : []
			]
		}));
		const total = Math.max(1, Math.ceil(entries.length / perPage));
		const targetRealm = realm && normalizeRealm(realm) !== normalizeRealm(selected.stageName) ? normalizeRealm(realm) : void 0;
		const targetIndex = refining ? refiningLayer ? entries.findIndex((entry) => normalizeRealm(entry.title) === refiningLayer) : -1 : targetRealm ? features.findIndex((feature) => normalizeRealm(feature.realm) === targetRealm) : -1;
		const current = numbered ? 1 : match[2] === void 0 && targetIndex >= 0 ? Math.floor(targetIndex / perPage) + 1 : Math.min(page, total);
		const sections = entries.slice((current - 1) * perPage, current * perPage);
		const directoryPage = Math.floor(stages.indexOf(selected) / directoryPageSize) + 1;
		const showCurrentRealm = !refining && currentRealm && selected.stageLevel === currentStage?.stageLevel;
		await message.send(buildBubble({
			...context,
			title: "天书 · " + selected.stageName,
			sections: [...showCurrentRealm ? [{
				plain: true,
				lines: [`当前境界：${currentRealm}`]
			}] : [], ...sections.length ? sections : [{ lines: ["状态：此境界暂无新增玩法。"] }]],
			nav: total > 1 ? {
				current,
				total,
				command: "/天书 " + selected.stageName + " {page}"
			} : void 0,
			footer: [[...realmHelp(!refining && targetIndex >= 0 && realm ? realm : selected.stageName), ...numbered && page < stages.length ? [{
				label: "下个大境界",
				command: "/天书 " + (page + 1)
			}] : []], [{
				label: "返回境界目录",
				command: directoryPage > 1 ? `${directory.command} ${directoryPage}` : directory.command
			}, back]]
		}));
	} catch {
		await message.send(buildBubble({
			...context,
			title: "天书",
			status: "fail",
			sections: [{ lines: ["状态：天书暂时不可用，请稍后重试。"] }],
			footer: [[back], [myHelp]]
		}));
	}
});

//#endregion
export { res_default as default };