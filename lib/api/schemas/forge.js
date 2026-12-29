//#region src/api/schemas/forge.ts
const forgeStatFields = {
	physicalAttack: "物攻",
	magicAttack: "法攻",
	physicalDefense: "物防",
	magicDefense: "法防",
	hp: "生命",
	speed: "速度",
	physicalAttackPercent: "物攻加成",
	magicAttackPercent: "法攻加成",
	physicalDefensePercent: "物防加成",
	magicDefensePercent: "法防加成",
	hpPercent: "生命加成",
	critRate: "暴击率",
	critDamage: "暴击伤害"
};
function object(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("锻造接口对象不完整");
	return value;
}
function fields(value, strings, integers, booleans) {
	const row = object(value);
	for (const key of strings) if (typeof row[key] !== "string") throw new Error(`锻造接口缺少文本 ${key}`);
	for (const key of integers) if (!Number.isSafeInteger(row[key])) throw new Error(`锻造接口整数无效 ${key}`);
	for (const key of booleans) if (typeof row[key] !== "boolean") throw new Error(`锻造接口状态无效 ${key}`);
	return row;
}
function array(value) {
	if (!Array.isArray(value)) throw new Error("锻造接口列表不完整");
	return value;
}
function stats(value) {
	const row = object(value);
	for (const key of Object.keys(forgeStatFields)) if (typeof row[key] !== "number" || !Number.isFinite(row[key])) throw new Error(`锻造属性无效 ${key}`);
}
function materials(value) {
	for (const row of array(value)) fields(row, ["name", "source"], [
		"itemId",
		"required",
		"available",
		"listed"
	], ["locked"]);
}
function recipe(value) {
	const row = fields(value, [
		"name",
		"grade",
		"type",
		"requiredRealm",
		"reason",
		"toolType"
	], [
		"id",
		"requiredLevel",
		"spiritStoneCost",
		"toolGrade"
	], [
		"canEquip",
		"learned",
		"assessment",
		"completed",
		"canCraft",
		"tradeable"
	]);
	if (row.baseExp !== void 0 && (!Number.isSafeInteger(row.baseExp) || Number(row.baseExp) < 0)) throw new Error("锻造基础经验无效");
	if (row.craftRequiredLevel !== void 0 && (!Number.isSafeInteger(row.craftRequiredLevel) || row.craftRequiredLevel < 0)) throw new Error("锻造制造等级无效");
	if (row.earlyCraft !== void 0 && typeof row.earlyCraft !== "boolean") throw new Error("提前锻造标记无效");
	if (row.earlyCraft === true && row.craftRequiredLevel === void 0) throw new Error("提前锻造缺少制造等级");
	if (row.craftTool !== void 0 && typeof row.craftTool !== "string") throw new Error("锻造工具无效");
	fields(row.equipment, ["name"], ["id"], []);
	stats(row.equipment);
	materials(row.materials);
	for (const value of array(row.attributes)) {
		const a = fields(value, [
			"key",
			"name",
			"unit"
		], [], []);
		for (const k of ["min", "max"]) if (typeof a[k] !== "number" || !Number.isFinite(a[k])) throw new Error("锻造属性范围无效");
	}
}
function parseForgeOverview(value) {
	const row = fields(value, [
		"reason",
		"title",
		"advanceReason",
		"nextTitle",
		"entryRealm"
	], [
		"level",
		"exp",
		"expRequired",
		"assessmentDone",
		"assessmentRequired"
	], [
		"available",
		"joined",
		"canAdvance",
		"canJoin"
	]);
	array(row.recipes).forEach(recipe);
	if (row.unlockedSets !== void 0 && array(row.unlockedSets).some((name) => typeof name !== "string" || !name.trim())) throw new Error("锻造解锁套装无效");
	if (row.learnableBlueprints !== void 0) array(row.learnableBlueprints).forEach((value) => {
		const blueprint = fields(value, ["name"], ["storageId", "recipeId"], []);
		if (Number(blueprint.storageId) < 1 || Number(blueprint.recipeId) < 1 || !String(blueprint.name).trim()) throw new Error("可学习图纸无效");
	});
	if (row.equippedTools !== void 0 && row.equippedTools !== null) array(row.equippedTools).forEach((tool) => fields(tool, [
		"name",
		"typeName",
		"grade"
	], [], []));
	return value;
}
function parseForgeLearnBlueprintResult(value) {
	const row = fields(value, ["name", "recipeName"], ["storageId", "recipeId"], []);
	if (Number(row.storageId) < 1 || Number(row.recipeId) < 1 || !String(row.name).trim() || !String(row.recipeName).trim()) throw new Error("图纸学习结果无效");
	return value;
}
function parseTutorialTool(value) {
	const tool = fields(value, [
		"name",
		"type",
		"grade"
	], [
		"templateId",
		"gradeLevel",
		"permission"
	], []);
	if (Number(tool.templateId) <= 0 || Number(tool.gradeLevel) < 0 || Number(tool.permission) < 0 || Number(tool.permission) % 4 >= 2 || !String(tool.name).trim() || !String(tool.type).trim()) throw new Error("锻造入门工具定义无效");
}
function parseForgePreview(value) {
	const row = fields(value, ["token"], ["expiresAt", "expGained"], ["tutorial", "assessmentNew"]);
	recipe(row.recipe);
	if (row.professionLevel !== void 0 && (!Number.isSafeInteger(row.professionLevel) || Number(row.professionLevel) < 0)) throw new Error("锻造职业阶段无效");
	if (row.tutorialTool !== void 0) {
		parseTutorialTool(row.tutorialTool);
		if (!row.tutorial) throw new Error("普通制作出现入门工具奖励");
	}
	return value;
}
function parseForgeResult(value) {
	const row = fields(value, [
		"name",
		"crafter",
		"createdAt",
		"currentEquipment"
	], [
		"craftId",
		"recipeId",
		"expGained",
		"spiritStoneCost",
		"crafterId"
	], [
		"assessmentNew",
		"tutorial",
		"replayed",
		"canEquip"
	]);
	const equipment = fields(row.equipment, [], [
		"id",
		"equipmentId",
		"userId",
		"permission"
	], []);
	stats(equipment);
	if (equipment.crafterName !== null && typeof equipment.crafterName !== "string") throw new Error("锻造署名无效");
	materials(row.materials);
	if (row.tutorialTool !== void 0) {
		parseTutorialTool(row.tutorialTool);
		const tool = fields(row.tutorialTool, [], ["instanceId"], ["equipped"]);
		if (!row.tutorial || Number(tool.instanceId) <= 0) throw new Error("锻造入门工具奖励无效");
	}
	for (const value of array(row.comparisons)) {
		const a = fields(value, [
			"key",
			"name",
			"unit"
		], [], []);
		for (const k of [
			"value",
			"current",
			"delta"
		]) if (typeof a[k] !== "number" || !Number.isFinite(a[k])) throw new Error("锻造属性对比无效");
	}
	if (row.craftTool !== void 0 && typeof row.craftTool !== "string") throw new Error("锻造工具无效");
	return value;
}
function parseForgeHistory(value) {
	const row = fields(value, [], ["page"], ["hasMore"]);
	for (const value of array(row.items)) parseForgeResult(fields(value, [], [], ["owned", "exists"]).result);
	return value;
}
function validateEscrowTotal(cost, fee) {
	if (!Number.isSafeInteger(cost) || !Number.isSafeInteger(fee) || Number(cost) < 0 || Number(fee) < 0 || !Number.isSafeInteger(Number(cost) + Number(fee))) throw new Error("锻造托管总额超出安全整数范围");
}
function parseForgeOrderPreview(value) {
	parseForgePreview(value);
	const row = fields(value, ["crafterName"], [
		"crafterId",
		"fee",
		"lifetimeSeconds"
	], []);
	validateEscrowTotal(object(row.recipe).spiritStoneCost, row.fee);
	if (Number(row.crafterId) <= 0 || Number(row.fee) < 0 || Number(row.lifetimeSeconds) <= 0 || row.tutorial) throw new Error("锻造委托预览无效");
	return value;
}
function parseForgeOrder(value) {
	const row = fields(value, [
		"ownerName",
		"crafterName",
		"status",
		"name"
	], [
		"id",
		"ownerId",
		"crafterId",
		"expiresAt",
		"fee",
		"spiritStoneCost"
	], ["canAccept", "canCancel"]);
	if (![
		"pending",
		"delivered",
		"cancelled",
		"expired"
	].includes(String(row.status))) throw new Error("锻造委托状态无效");
	if ([
		"id",
		"ownerId",
		"crafterId",
		"expiresAt"
	].some((key) => Number(row[key]) <= 0) || row.ownerId === row.crafterId || Number(row.fee) < 0 || Number(row.spiritStoneCost) < 0) throw new Error("锻造委托数据无效");
	if (row.status !== "pending" && (row.canAccept || row.canCancel)) throw new Error("已结束的锻造委托仍有操作权限");
	if (row.refundPending !== void 0 && typeof row.refundPending !== "boolean") throw new Error("锻造委托待退款标记无效");
	if (row.refundPending && (row.status !== "pending" || row.canAccept)) throw new Error("锻造委托待退款状态与操作权限不一致");
	validateEscrowTotal(row.spiritStoneCost, row.fee);
	materials(row.materials);
	if (row.result !== null) parseForgeResult(row.result);
	if (row.status === "delivered") {
		if (row.result === null) throw new Error("锻造委托缺少交付结果");
		const result = row.result;
		if (result.equipment.userId !== row.ownerId || result.crafterId !== row.crafterId) throw new Error("锻造委托交付归属无效");
	} else if (row.result !== null) throw new Error("未交付的锻造委托出现成品");
	return value;
}
function parseForgeOrders(value) {
	array(fields(value, [], ["page"], ["hasMore"]).items).forEach(parseForgeOrder);
	return value;
}
function parseForgeHistoryList(value) {
	const row = fields(value, [], ["page"], ["hasMore"]);
	if (row.summary !== true) {
		const full = parseForgeHistory(value);
		return {
			...full,
			items: full.items.map(({ result, owned, exists }) => ({
				...result,
				owned,
				exists
			}))
		};
	}
	for (const item of array(row.items)) fields(item, ["name", "crafter"], ["craftId", "expGained"], [
		"tutorial",
		"owned",
		"exists"
	]);
	return value;
}
function parseForgeOrderList(value) {
	const row = fields(value, [], ["page"], ["hasMore"]);
	if (row.summary !== true) return parseForgeOrders(value);
	for (const item of array(row.items)) {
		const o = fields(item, [
			"ownerName",
			"crafterName",
			"status",
			"name"
		], [
			"id",
			"ownerId",
			"crafterId",
			"fee",
			"spiritStoneCost"
		], ["refundPending"]);
		if (![
			"pending",
			"delivered",
			"cancelled",
			"expired"
		].includes(String(o.status)) || o.refundPending && o.status !== "pending") throw new Error("锻造委托状态无效");
		if ([
			"id",
			"ownerId",
			"crafterId"
		].some((key) => Number(o[key]) <= 0) || o.ownerId === o.crafterId) throw new Error("锻造委托数据无效");
		validateEscrowTotal(o.spiritStoneCost, o.fee);
	}
	return value;
}

//#endregion
export { forgeStatFields, parseForgeHistory, parseForgeHistoryList, parseForgeLearnBlueprintResult, parseForgeOrder, parseForgeOrderList, parseForgeOrderPreview, parseForgeOrders, parseForgeOverview, parseForgePreview, parseForgeResult };