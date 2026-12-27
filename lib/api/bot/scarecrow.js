import { exactInteger } from "../core/exact-json.js";
import { requestBackend, writeContext } from "./client.js";

//#region src/api/bot/scarecrow.ts
function row(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("稻草人测试响应不完整");
	return value;
}
function integerField(value) {
	if (typeof value !== "number" || !Number.isSafeInteger(value)) throw new Error("稻草人测试响应不完整");
	return value;
}
function damageField(value, exact) {
	if (exact !== void 0) {
		if (typeof exact !== "string" || !/^(0|[1-9]\d*)$/.test(exact)) throw new Error("稻草人测试响应不完整");
		const parsed = BigInt(exact);
		return parsed <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(parsed) : parsed;
	}
	return exactInteger(value);
}
function numberField(value) {
	if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("稻草人测试响应不完整");
	return value;
}
async function challengeBackendScarecrow(bid, uid, roundsText, request) {
	if (!bid.trim() || !Number.isSafeInteger(uid) || uid < 1 || roundsText !== void 0 && !/^\d+$/.test(roundsText)) throw new Error("稻草人测试参数无效");
	return parseBackendScarecrow(await requestBackend(bid, "post_players_id_scarecrow_challenge", {
		path: { id: uid },
		body: { ...roundsText === void 0 ? {} : { roundsText } },
		...writeContext(request)
	}));
}
function parseBackendScarecrow(value) {
	const data = row(value);
	const summary = row(data.summary);
	if (typeof data.logId !== "string" || !Array.isArray(summary.skills) || typeof summary.critRateText !== "string" || typeof summary.buffDamageShareText !== "string" || typeof summary.maxSingleDamageSkill !== "string") throw new Error("稻草人测试响应不完整");
	const skills = summary.skills.map((value) => {
		const skill = row(value);
		if (typeof skill.skillName !== "string" || typeof skill.damageShareText !== "string") throw new Error("稻草人测试响应不完整");
		return {
			skillName: skill.skillName,
			count: integerField(skill.count),
			totalDamage: damageField(skill.totalDamage, skill.totalDamageText),
			...typeof skill.totalDamageText === "string" ? { totalDamageText: skill.totalDamageText } : {},
			damageShareText: skill.damageShareText
		};
	});
	const target = data.target === void 0 ? void 0 : parseScarecrowTarget(data.target);
	return {
		...target ? { target } : {},
		...data.overrides === void 0 ? {} : { overrides: parseScarecrowOverrides(data.overrides) },
		logId: data.logId,
		rounds: integerField(data.rounds),
		summary: {
			totalDamage: damageField(summary.totalDamage, summary.totalDamageText),
			...typeof summary.totalDamageText === "string" ? { totalDamageText: summary.totalDamageText } : {},
			skillDamage: damageField(summary.skillDamage, summary.skillDamageText),
			...typeof summary.skillDamageText === "string" ? { skillDamageText: summary.skillDamageText } : {},
			buffDamage: damageField(summary.buffDamage, summary.buffDamageText),
			...typeof summary.buffDamageText === "string" ? { buffDamageText: summary.buffDamageText } : {},
			skills,
			totalSkillAttacks: integerField(summary.totalSkillAttacks),
			critCount: integerField(summary.critCount),
			critRate: numberField(summary.critRate),
			critRateText: summary.critRateText,
			buffDamageShareText: summary.buffDamageShareText,
			maxSingleDamage: damageField(summary.maxSingleDamage, summary.maxSingleDamageText),
			...typeof summary.maxSingleDamageText === "string" ? { maxSingleDamageText: summary.maxSingleDamageText } : {},
			maxSingleDamageSkill: summary.maxSingleDamageSkill,
			maxSingleDamageRound: integerField(summary.maxSingleDamageRound)
		}
	};
}
function parseScarecrowTarget(input) {
	const target = row(input);
	if (typeof target.realmName !== "string") throw new Error("稻草人测试响应不完整");
	return {
		realmName: target.realmName,
		hp: exactInteger(target.hp),
		physicalDefense: exactInteger(target.physicalDefense),
		magicDefense: exactInteger(target.magicDefense)
	};
}
function nameField(value) {
	if (typeof value !== "string" || !value) throw new Error("稻草人配装响应不完整");
	return value;
}
function isScarecrowKind(value) {
	return value === "equipment" || value === "skill" || value === "artifact";
}
function parseScarecrowOverrides(input) {
	if (!Array.isArray(input)) throw new Error("稻草人配装响应不完整");
	return input.map((item) => {
		const value = row(item);
		if (!isScarecrowKind(value.kind)) throw new Error("稻草人配装响应不完整");
		return {
			kind: value.kind,
			slot: integerField(value.slot),
			templateId: integerField(value.templateId),
			name: nameField(value.name),
			...value.value === void 0 ? {} : { value: integerField(value.value) }
		};
	});
}
function parseScarecrowLoadout(input) {
	const data = row(input);
	const options = (input) => {
		if (input === void 0) return [];
		if (!Array.isArray(input)) throw new Error("稻草人配装响应不完整");
		return input.map((item) => {
			const option = row(item);
			const id = integerField(option.id);
			if (id < 1) throw new Error("稻草人配装响应不完整");
			return {
				id,
				name: nameField(option.name)
			};
		});
	};
	return {
		target: parseScarecrowTarget(data.target),
		overrides: parseScarecrowOverrides(data.overrides),
		slots: options(data.slots),
		choices: options(data.choices),
		page: data.page === void 0 ? 1 : integerField(data.page),
		total: data.total === void 0 ? 1 : integerField(data.total),
		maxValue: data.maxValue === void 0 ? void 0 : integerField(data.maxValue)
	};
}

//#endregion
export { challengeBackendScarecrow, isScarecrowKind, parseBackendScarecrow, parseScarecrowLoadout };