//#region src/response/recycle/contract.ts
const reference = /^r1_[0-9a-z]{1,13}_rc_[0-9a-z]{1,13}_[a-f0-9]{24}$/;
const validId = (s) => /^[1-9]\d*$/.test(s) && Number.isSafeInteger(Number(s));
function recycleCommand(text) {
	const raw = text.trim().replace(/^[!！/#＃]/, "");
	const [verb, kind, arg, ref, ...extra] = raw.split(/\s+/);
	if (![
		"回收",
		"回收说明",
		"回收明细",
		"确认回收",
		"取消回收"
	].includes(verb)) return;
	const usage = { action: "usage" };
	if (extra.length || [...raw].length > 79) return usage;
	if (verb === "回收说明" && !kind) return { action: "rules" };
	if (verb === "确认回收" || verb === "取消回收") return !arg && reference.test(kind) ? {
		action: verb === "确认回收" ? "confirm" : "cancel",
		reference: kind
	} : usage;
	if (verb === "回收" && !kind) return { action: "home" };
	if (verb === "回收明细" && reference.test(kind) && !ref && (!arg || /^p[1-9]\d{0,3}$/.test(arg))) return {
		action: "detail",
		reference: kind,
		page: arg ? Number(arg.slice(1)) : 1
	};
	if (kind !== "本命物" && kind !== "功法" && kind !== "装备") return usage;
	const category = kind === "装备" ? { category: "equipment" } : kind === "功法" ? { category: "skill_book" } : {};
	if (verb === "回收明细" && validId(arg) && !ref) return {
		...category,
		action: "detail",
		id: Number(arg)
	};
	if (verb !== "回收" || ref) return usage;
	if (!arg || /^p[1-9]\d{0,6}$/.test(arg)) return {
		...category,
		action: "list",
		page: arg ? Number(arg.slice(1)) : 1
	};
	return validId(arg) ? {
		...category,
		action: "quote",
		id: Number(arg)
	} : usage;
}
const natural = (v) => Number.isSafeInteger(v) && v >= 0;
const positive = (v) => natural(v) && v > 0;
const invalid = () => {
	throw new Error("回收响应无效");
};
function checkItem(i, full) {
	if (!i || i.category === "equipment" && (i.book || i.upgraded || i.jadeDao) || [
		i.ore,
		i.refineMaterial,
		i.stone
	].some((n) => n !== void 0 && (i.category !== "equipment" || !natural(n))) || i.book !== void 0 && typeof i.book !== "boolean" || !positive(i.id) || typeof i.name !== "string" || !i.name || typeof i.grade !== "string" || !i.grade || typeof i.upgraded !== "boolean" || !natural(i.wash) || !natural(i.paid) || i.jadeBody !== void 0 && !positive(i.jadeBody) || i.jadeMaterials !== void 0 && !positive(i.jadeMaterials) || i.jadeDao !== void 0 && (!positive(i.jadeDao) || i.jadeDao > i.paid) || !!i.jadeDao !== !!(i.jadeBody ?? i.jadeMaterials) || i.returned !== void 0 && (typeof i.returned !== "boolean" || i.returned && !i.jadeBody) || !natural(i.amount) || i.crystalPaid !== void 0 && !natural(i.crystalPaid) || i.crystalAmount !== void 0 && !natural(i.crystalAmount) || !i.amount && !i.crystalAmount || i.amount > i.paid || (i.crystalAmount ?? 0) > (i.crystalPaid ?? 0) || !positive(i.count)) invalid();
	if (full && (!Array.isArray(i.lines) || !i.lines.length || i.lines.some((l) => !l || typeof l.body !== "boolean" || l.crystal !== void 0 && typeof l.crystal !== "boolean" || !/^\d{4}-\d{2}-\d{2}$/.test(l.date) || !natural(l.days) || !positive(l.rate) || l.rate > 9e3 || l.rate < 2e3 || l.jadeUnit !== void 0 && (!positive(l.jadeUnit) || l.crystal === true || !i.jadeDao) || !positive(l.unit) || !positive(l.count) || !natural(l.amount)))) invalid();
}
function parseRecycle(data, action, id, book, equipment = false) {
	const v = data;
	if (!v || typeof v.mode !== "string") return invalid();
	switch (v.mode) {
		case "rules":
		case "usage":
		case "home":
			if (action !== v.mode) invalid();
			break;
		case "list":
			if (action !== "list" || !positive(v.page) || !positive(v.pages) || v.page > v.pages || !natural(v.total)) invalid();
			if (v.total === 0 && v.items === void 0) v.items = [];
			if (!Array.isArray(v.items) || v.items.length > 3 || !!v.items.length !== !!v.total) invalid();
			v.items.forEach((i) => {
				checkItem(i, false);
				if (book !== void 0 && (!!i.book !== book || i.category === "equipment" !== equipment)) invalid();
			});
			break;
		case "quote":
		case "detail":
			if (action !== v.mode || !reference.test(v.reference)) invalid();
			checkItem(v.item, true);
			if (book !== void 0 && (!!v.item.book !== book || v.item.category === "equipment" !== equipment) || id !== void 0 && v.item.id !== id || [..."/回收明细 " + v.reference + " p9999"].length > 80) invalid();
			break;
		case "done":
			if (![
				"confirm",
				"cancel",
				"detail"
			].includes(action) || !natural(v.balance)) invalid();
			checkItem(v.item, true);
			if (v.item.crystalAmount && !natural(v.crystalBalance ?? -1)) invalid();
			break;
		case "blocked":
		case "expired":
			if (typeof v.reason !== "string" || !v.reason) invalid();
			break;
		case "cancelled":
			if (![
				"confirm",
				"cancel",
				"detail"
			].includes(action)) invalid();
			break;
		default: return invalid();
	}
	return v;
}

//#endregion
export { parseRecycle, recycleCommand };