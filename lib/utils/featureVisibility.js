import { getQQBotAppIds } from "./qqBotIdentity.js";
import { recordBackendStatus } from "../api/bot/backend-availability.js";
import { getBackendConfig } from "../api/bot/config.js";
import { internalCommandText } from "./commandPrefix.js";
import { isPublicNavigation } from "./publicNavigation.js";
import { presentationAccessFor } from "../api/bot/presentation-access-state.js";
import { parseFateCommand } from "./fateCommand.js";
import { getBackendPresentationAccess, parseBackendTianshuContent } from "../api/bot/tianshu-content.js";
import { Format, logger } from "alemonjs";

//#region src/utils/featureVisibility.ts
const runtimes = /* @__PURE__ */ new Map();
let activated = false;
const runtimeKey = () => {
	const config = getBackendConfig();
	return {
		config,
		key: JSON.stringify([
			config.url,
			config.apiBase,
			config.robotAuthToken
		])
	};
};
const canonical = (value) => internalCommandText(value.replace(/^notAutoConfirmation:/, "")).trim().replace(/^\//, "").trim().replace(/\s+/g, " ");
function policyFrom(content) {
	if (content.gateVersion !== 1 || !content.commandFeatures || !content.featureCatalog) throw new Error("服务端缺少完整的气泡功能规则");
	const features = new Map(content.featureCatalog.flatMap((group) => group.features.map((feature) => [feature.id, feature])));
	const commands = Object.entries(content.commandFeatures);
	if (!commands.length || commands.some(([, feature]) => !features.has(feature))) throw new Error("气泡指令规则引用了未知功能");
	for (const [alias, ordinary] of [
		["引气入体", "继续引导"],
		["一键服用 培元丹", "服用"],
		["一键服用 陪元丹", "服用"],
		["一键服用 确认", "确认培元丹"],
		["一键服用 取消", "取消培元丹"],
		["确认修为溢出", "我"],
		["今日不再提醒修为溢出", "我"],
		["配置修为溢出确认", "我的设置"]
	]) {
		const feature = content.commandFeatures[ordinary];
		if (!content.commandFeatures[alias] && feature) commands.push([alias, feature]);
	}
	return {
		commands: commands.sort(([a], [b]) => b.length - a.length || a.localeCompare(b)),
		zero: new Set([...features].filter(([, feature]) => feature.realmReached).map(([id]) => id))
	};
}
/** Activate before loading: a failed startup must not expose a broad menu. */
async function startFeatureVisibility() {
	activated = true;
	const { config, key } = runtimeKey();
	if ((config.channelMode || process.env.login === "qq-bot") && !getQQBotAppIds().length) return;
	const runtime = runtimes.get(key) ?? {};
	runtimes.set(key, runtime);
	if (runtime.policy) return;
	runtime.pending ??= (async () => {
		if (!config.url || !config.robotAuthToken) throw new Error("后端 API 未配置");
		const response = await fetch(`${config.url}${config.apiBase}/v1/content/tianshu`, {
			headers: { Authorization: `Bearer ${config.robotAuthToken}` },
			signal: AbortSignal.timeout(config.timeoutMs)
		}).catch((error) => {
			config.onUnavailable?.();
			throw error;
		});
		if (!response.ok) {
			const data = config.onUnavailable && response.status === 404 ? await response.json().catch(() => void 0) : void 0;
			recordBackendStatus(config, response.status, typeof data?.error?.code === "string");
			throw new Error(`功能规则读取失败 (${response.status})`);
		}
		const envelope = await response.json().catch((error) => {
			config.onUnavailable?.();
			throw error;
		});
		runtime.policy = policyFrom(parseBackendTianshuContent(envelope.data));
	})();
	const pending = runtime.pending;
	try {
		await pending;
	} finally {
		if (runtime.pending === pending) runtime.pending = void 0;
	}
}
function featureFor(command, policy) {
	const text = canonical(command);
	const fishInventory = [
		"储物袋 渔获",
		"物品详情 渔获",
		"锁定 渔获",
		"解锁 渔获",
		"出售 渔获"
	].find((alias) => text === alias || text.startsWith(alias + " "));
	if (fishInventory) return policy.commands.find(([alias]) => alias === fishInventory)?.[1] ?? policy.commands.find(([alias]) => alias === "垂钓 渔获" || alias === "垂钓")?.[1];
	const feature = policy.commands.find(([alias]) => text === alias || text.startsWith(alias + " "))?.[1];
	if (!feature && text.startsWith("改命 ")) {
		const args = parseFateCommand("/" + text);
		if (args) return featureFor(args.category === "灵根" || args.reference?.split("_")[2] === "fr" ? "灵根" : "天赋", policy);
	}
	if (!feature && (text === "个人中心" || text === "全部资产")) return featureFor("我的资料", policy);
	if (!feature && text === "回归活动") return policy.commands.find(([alias]) => alias === "回归奖励")?.[1];
	if (!feature && /^时空活动(?: |$)/.test(text)) {
		const legacyFeature = policy.commands.find(([alias]) => alias === "位面活动")?.[1];
		if (legacyFeature) return legacyFeature;
	}
	if (!feature && (/^(时空活动|位面活动)(?: |$)/.test(text) || /^(新春|半月活动|商运|万宝楼商运|我的状态|打劫队|立即抢商队|组队抢商队|查看劫货进度|查看商运战报|预览商运斗法|确认商运斗法|确认商运出战|加入商运护卫|确认商运护卫|退出商运护卫|递补商运主守|商运结案|确认商运结案|加入商运临时队|退出商运临时队|商运归还分成|确认商运分成)(?: |$)/.test(text))) return policy.commands.find(([alias]) => alias === "我的活动")?.[1];
	return feature;
}
async function presentationCommandFilter(event) {
	const { key } = runtimeKey();
	const runtime = runtimes.get(key) ?? {};
	if (!activated) return () => true;
	runtimes.set(key, runtime);
	if (!runtime.policy) try {
		await startFeatureVisibility();
	} catch {}
	const policy = runtimes.get(runtimeKey().key)?.policy;
	if (!policy) return () => false;
	let reached = Object.fromEntries([...policy.zero].map((id) => [id, true]));
	if (event?.UserId) try {
		reached = await presentationAccessFor(event, () => getBackendPresentationAccess(event.UserId));
	} catch {
		logger.warn("气泡功能状态暂不可用，仅显示已确认的零门槛入口");
	}
	return Object.assign((command) => {
		const feature = featureFor(command, policy);
		return feature !== void 0 && reached[feature] === true;
	}, { known: (command) => featureFor(command, policy) !== void 0 });
}
/** Clone the message tree: quote snapshots, retries and shared templates stay intact. */
function filterFeatureText(text, allowed) {
	return text.split("\n").filter((line) => {
		return [...line.matchAll(/(?=(?:^|[\s·：:（(【[])([/!！#＃](?![/\s\d])[^/!！#＃\n\]】）)]*))/g)].map((match) => match[1]).every((command) => allowed.known && !allowed.known(command) ? true : allowed(command));
	}).join("\n");
}
function filterFeatureFormat(format, allowed, wholeMenu = true) {
	const walk = (nodes, menu) => nodes.flatMap((raw) => {
		if (!raw || typeof raw !== "object") return [raw];
		const node = raw;
		const filter = menu || isPublicNavigation(node);
		if (node.type === "MD.button" || node.type === "Button") {
			if (node.options?.type === "link") return [raw];
			if (typeof node.options?.data !== "string" || !node.options.data.trim() || filter && allowed && !allowed(node.options.data)) return [];
		}
		if (Array.isArray(node.value)) {
			const value = walk(node.value, filter);
			if (!value.length) return [];
			if (filter && node.type === "MD.blockquote" && node.value[0]?.type === "MD.button" && !value.some((child) => child?.type === "MD.button")) return [];
			return [{
				...node,
				value
			}];
		}
		if (filter && allowed && typeof node.value === "string" && [
			"Text",
			"MD.text",
			"MD.content",
			"MD.blockquote",
			"MarkdownOriginal"
		].includes(node.type)) {
			const value = filterFeatureText(node.value, allowed);
			return value || node.value === "" ? [{
				...node,
				value
			}] : [];
		}
		return [raw];
	});
	const result = Format.create();
	result.value.push(...walk(format.value, wholeMenu));
	return result;
}
function filterOutgoingFeatures(content, allowed) {
	const keyboard = content.keyboard;
	const rows = keyboard?.rows?.map((row) => row.filter((button) => button.action.type === "link" || allowed(button.action.data))).filter((row) => row.length > 0);
	return {
		...content,
		...content.text !== void 0 ? { text: filterFeatureText(content.text, allowed) } : {},
		...content.markdown?.content !== void 0 ? { markdown: {
			...content.markdown,
			content: filterFeatureText(content.markdown.content, allowed)
		} } : {},
		...keyboard ? { keyboard: rows?.length ? { rows } : void 0 } : {}
	};
}

//#endregion
export { filterFeatureFormat, filterOutgoingFeatures, presentationCommandFilter, startFeatureVisibility };