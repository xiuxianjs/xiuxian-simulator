import { requestBackend, writeContext } from "./client.js";

//#region src/api/bot/soul-path.ts
const row = (value, message) => {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(message);
	return value;
};
const integer = (value, message) => {
	if (typeof value !== "number" || !Number.isSafeInteger(value)) throw new Error(message);
	return value;
};
const text = (value, message) => {
	if (typeof value !== "string") throw new Error(message);
	return value;
};
const pathKey = (value) => value === "xuan_fa" || value === "lian_ti" || value === "yu_qi";
const direction = (value) => value === "ding_hun" || value === "yang_po" || value === "wu_dao" || value === "chu_qiao";
const nullableText = (value, message) => {
	if (value === null || typeof value === "string") return value;
	throw new Error(message);
};
const stateError = "神魂状态响应不完整";
const boolean = (value) => {
	if (typeof value !== "boolean") throw new Error(stateError);
	return value;
};
const strings = (value) => {
	if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) throw new Error(stateError);
	return [...value];
};
const array = (value, parse) => {
	if (!Array.isArray(value)) throw new Error(stateError);
	return value.map(parse);
};
const parseSoulNode = (value) => {
	const data = row(value, stateError);
	return {
		key: text(data.key, stateError),
		name: text(data.name, stateError),
		description: text(data.description, stateError),
		unlocked: boolean(data.unlocked),
		requirementText: text(data.requirementText, stateError),
		requiredInsight: integer(data.requiredInsight, stateError),
		requiredProficiency: integer(data.requiredProficiency, stateError),
		canAdvance: boolean(data.canAdvance)
	};
};
function requireBid(bid) {
	if (!bid?.trim()) throw new Error("操作缺少平台身份");
	return bid;
}
function parseMaterials(value) {
	return array(value, (item) => {
		const material = row(item, stateError);
		return {
			name: text(material.name, stateError),
			quantity: integer(material.quantity, stateError)
		};
	});
}
function currentPath(value) {
	if (value !== null && !pathKey(value)) throw new Error(stateError);
	return value;
}
function parseNextNode(value) {
	const n = row(value, stateError);
	return {
		name: text(n.name, stateError),
		requirementText: text(n.requirementText, stateError),
		canAdvance: boolean(n.canAdvance)
	};
}
function parseSoulSource(value) {
	const panel = row(row(value, stateError).panel, stateError);
	return { panel: {
		materials: parseMaterials(panel.materials),
		materialSourceLines: strings(panel.materialSourceLines),
		nurtureRuleLines: strings(panel.nurtureRuleLines)
	} };
}
function parseSoulPanel(value) {
	const data = row(value, stateError);
	const panel = row(data.panel, stateError);
	return {
		stability: integer(data.stability, "神魂状态响应不完整"),
		insight: integer(data.insight, "神魂状态响应不完整"),
		lowYieldStreak: integer(data.lowYieldStreak, "神魂状态响应不完整"),
		pathKey: currentPath(data.pathKey),
		pathName: nullableText(data.pathName, "神魂状态响应不完整"),
		pathProficiency: integer(data.pathProficiency, "神魂状态响应不完整"),
		effectsMaintenance: boolean(data.effectsMaintenance),
		panel: {
			pathStage: text(panel.pathStage, stateError),
			dailyNurtureText: text(panel.dailyNurtureText, stateError),
			materials: parseMaterials(panel.materials),
			dailyDungeonClaimed: boolean(panel.dailyDungeonClaimed),
			dailyMaterialDirectionName: text(panel.dailyMaterialDirectionName, stateError),
			nextNode: panel.nextNode === null ? null : parseNextNode(panel.nextNode),
			canReroll: boolean(panel.canReroll),
			actionUnavailable: text(panel.actionUnavailable, stateError),
			nurtureUnavailable: text(panel.nurtureUnavailable, stateError),
			nurtureOptions: array(panel.nurtureOptions, (item) => {
				const option = row(item, stateError);
				return {
					name: text(option.name, stateError),
					costText: text(option.costText, stateError),
					reserveWarning: text(option.reserveWarning, stateError),
					baseText: text(option.baseText, stateError)
				};
			})
		}
	};
}
function parseSoulPathState(value) {
	const data = row(value, stateError);
	const panel = row(data.panel, stateError);
	const summary = parseSoulPanel(value);
	return {
		...summary,
		unlockedNodes: strings(data.unlockedNodes),
		pathSwitchAvailableAt: nullableText(data.pathSwitchAvailableAt, stateError),
		panel: {
			...summary.panel,
			realmName: text(panel.realmName, stateError),
			nextNode: panel.nextNode === null ? null : parseSoulNode(panel.nextNode),
			materialSourceLines: strings(panel.materialSourceLines),
			nurtureRuleLines: strings(panel.nurtureRuleLines),
			switchCooldownActive: boolean(panel.switchCooldownActive),
			allComplete: boolean(panel.allComplete)
		},
		paths: array(data.paths, (item) => {
			const path = row(item, stateError);
			if (!pathKey(path.key)) throw new Error(stateError);
			return {
				key: path.key,
				name: text(path.name, stateError),
				proficiency: integer(path.proficiency, stateError),
				stage: text(path.stage, stateError),
				active: boolean(path.active),
				unlockedNodes: strings(path.unlockedNodes),
				nodes: array(path.nodes, parseSoulNode)
			};
		})
	};
}
function parseSoulPaths(value, requested) {
	const data = row(value, stateError);
	const panel = row(data.panel, stateError);
	const current = currentPath(data.pathKey);
	const selected = requested ?? current;
	const paths = array(data.paths, (item) => {
		const path = row(item, stateError);
		if (!pathKey(path.key)) throw new Error(stateError);
		const name = text(path.name, stateError);
		const tab = {
			key: path.key,
			name
		};
		if (!selected) {
			const nodes = Array.isArray(path.nodes) ? path.nodes : null;
			const entry = nodes ? row(nodes[0], stateError).description : path.entry;
			const complete = nodes ? row(nodes[2], stateError).description : path.complete;
			return {
				...tab,
				detail: null,
				intro: {
					entry: text(entry, stateError),
					complete: text(complete, stateError)
				}
			};
		}
		if (selected !== path.key) return {
			...tab,
			detail: null,
			intro: null
		};
		const nodes = array(path.nodes, (item) => {
			const node = row(item, stateError);
			const unlocked = boolean(node.unlocked);
			return {
				key: text(node.key, stateError),
				name: text(node.name, stateError),
				description: text(node.description, stateError),
				canAdvance: boolean(node.canAdvance),
				unlocked,
				requirementText: unlocked ? "" : text(node.requirementText, stateError)
			};
		});
		if (nodes.length !== 3) return {
			...tab,
			detail: null,
			intro: null
		};
		return {
			...tab,
			intro: null,
			detail: {
				name,
				stage: text(path.stage, stateError),
				active: boolean(path.active),
				proficiency: integer(path.proficiency, stateError),
				nodes
			}
		};
	});
	return {
		pathKey: current,
		pathSwitchAvailableAt: nullableText(data.pathSwitchAvailableAt, stateError),
		effectsMaintenance: boolean(data.effectsMaintenance),
		panel: {
			switchCooldownActive: boolean(panel.switchCooldownActive),
			allComplete: boolean(panel.allComplete)
		},
		paths
	};
}
function parseAction(value) {
	const data = row(value, "道途选择响应不完整");
	if (!pathKey(data.pathKey)) throw new Error("道途选择响应不完整");
	return {
		message: text(data.message, "道途选择响应不完整"),
		pathKey: data.pathKey,
		pathName: text(data.pathName, "道途选择响应不完整"),
		nodeName: text(data.nodeName, "道途选择响应不完整"),
		pathSwitchAvailableAt: nullableText(data.pathSwitchAvailableAt, "道途选择响应不完整")
	};
}
function parseSoulNurture(value) {
	const data = row(value, "神魂温养响应不完整");
	if (!direction(data.direction) || !Array.isArray(data.extraItems)) throw new Error("神魂温养响应不完整");
	return {
		direction: data.direction,
		directionName: text(data.directionName, "神魂温养响应不完整"),
		tier: text(data.tier, "神魂温养响应不完整"),
		tierName: text(data.tierName, "神魂温养响应不完整"),
		stabilityBefore: integer(data.stabilityBefore, "神魂温养响应不完整"),
		stabilityAfter: integer(data.stabilityAfter, "神魂温养响应不完整"),
		insightGained: integer(data.insightGained, "神魂温养响应不完整"),
		proficiencyGained: integer(data.proficiencyGained, "神魂温养响应不完整"),
		extraItems: data.extraItems.map((item) => {
			const fact = row(item, "神魂温养响应不完整");
			return {
				name: text(fact.name, "神魂温养响应不完整"),
				quantity: integer(fact.quantity, "神魂温养响应不完整")
			};
		}),
		dailyNurtureCount: integer(data.dailyNurtureCount, "神魂温养响应不完整"),
		dailyNurtureLimit: integer(data.dailyNurtureLimit, "神魂温养响应不完整"),
		dailyNurtureProgressText: text(data.dailyNurtureProgressText, "神魂温养响应不完整"),
		usedMonthCardExtra: typeof data.usedMonthCardExtra === "boolean" ? data.usedMonthCardExtra : (() => {
			throw new Error("神魂温养响应不完整");
		})(),
		rerollable: typeof data.rerollable === "boolean" ? data.rerollable : (() => {
			throw new Error("神魂温养响应不完整");
		})()
	};
}
async function getBackendSoulPathState(bid, uid, request) {
	return parseSoulPathState(await requestBackend(requireBid(bid), "get_players_id_soul_path", {
		path: { id: uid },
		requestId: request?.requestId
	}));
}
async function chooseBackendSoulPath(bid, uid, value, request) {
	return parseAction(await requestBackend(requireBid(bid), "post_players_id_soul_path_choose", {
		path: { id: uid },
		body: { pathKey: value },
		...writeContext(request)
	}));
}
async function nurtureBackendSoulPath(bid, uid, value, request) {
	return parseSoulNurture(await requestBackend(requireBid(bid), "post_players_id_soul_path_nurture", {
		path: { id: uid },
		body: { direction: value },
		...writeContext(request)
	}));
}
async function setBackendSoulSupplyDirection(bid, uid, value, request) {
	return parseSoulSupplyDirection(await requestBackend(requireBid(bid), "put_players_id_soul_path_supply_direction", {
		path: { id: uid },
		body: { direction: value },
		...writeContext(request)
	}));
}
function parseSoulSupplyDirection(value) {
	const data = row(value, "神魂补给响应不完整");
	if (data.direction !== null && !direction(data.direction)) throw new Error("神魂补给响应不完整");
	return {
		direction: data.direction,
		directionName: text(data.directionName, "神魂补给响应不完整"),
		message: text(data.message, "神魂补给响应不完整")
	};
}

//#endregion
export { chooseBackendSoulPath, getBackendSoulPathState, nurtureBackendSoulPath, parseSoulNurture, parseSoulPanel, parseSoulPathState, parseSoulPaths, parseSoulSource, parseSoulSupplyDirection, setBackendSoulSupplyDirection };