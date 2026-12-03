//#region src/response/bodyTraining/model.ts
/** Format the rational ledger for display. Integer combat bases use the credited floor. */
function displayAmount(value, digits = 3) {
	const match = /^(\d+)(?:\.(\d+)|\/(\d+))?$/.exec(String(value));
	if (!match) return "—";
	const fractional = match[2] ?? "";
	const n = BigInt(match[1] + fractional);
	const d = fractional ? 10n ** BigInt(fractional.length) : BigInt(match[3] || "1");
	if (d === 0n) return "—";
	if (digits === 0) return (n / d).toLocaleString("zh-CN");
	const scale = 10n ** BigInt(digits);
	const scaled = n * scale;
	if (n > 0n && scaled < d) return "<0." + "0".repeat(digits - 1) + "1";
	const rounded = (scaled + d / 2n) / d;
	const fraction = (rounded % scale).toString().padStart(digits, "0").replace(/0+$/, "");
	return (scaled % d ? "≈" : "") + (rounded / scale).toLocaleString("zh-CN") + (fraction ? "." + fraction : "");
}
function displayStat(key, value) {
	return key === "antiCritRate" ? displayAmount(value, 2).replace(/^≈/u, "") + "%" : displayAmount(value, 0);
}
const actionNames = {
	convert: "转化药力",
	start: "开始淬炼",
	choose: "应兆",
	settle: "收功",
	breakthrough: "突破",
	preset: "设置预设",
	reserve: "预留原料",
	read: "补读"
};
function historySummary(r) {
	const name = actionNames[r.action] ?? "行功记录";
	const unit = r.progressUnit === "standard-power" ? "进度" : "旧版进度";
	if (r.action === "start") return `${name} · 扣 ${displayAmount(r.cost, 0)} 药力`;
	if (r.action === "settle") return `${name} · 得 ${displayAmount(r.gain)} ${unit} · 返 ${displayAmount(r.refund)} 药力`;
	if (r.action === "convert") return `${name} · 得 ${displayAmount(r.gain)} 药力`;
	if (r.promotionFailed) return `晋级失败 · 损失 ${displayAmount(r.progressLost ?? "0")} 进度`;
	if (r.action === "breakthrough") return `${r.majorPromotion ? "晋级" : name} · 结转 ${displayAmount(r.applied)} ${unit}`;
	return name;
}
function settlementProgressLine(r) {
	return `实得进度 ${displayAmount(r.gain)} · 本阶生效 ${displayAmount(r.applied)} · 本轮留存 ${displayAmount(r.overflow)}`;
}
function receiptLines(r, standaloneAdvance = false) {
	if (r.action === "convert") return [
		...(r.items ?? []).map((item) => `已消耗 ${item.name} ×${item.quantity}`),
		`获得药力：${displayAmount(r.gain)}`,
		`药力 ${displayAmount(r.before)} → ${displayAmount(r.after)}`
	];
	const lines = [r.message];
	if (!r.progressUnit && [
		"start",
		"settle",
		"finish",
		"breakthrough"
	].includes(r.action)) lines.push("此笔进度按当时的旧版单位记录。");
	if (r.action === "settle" || r.action === "finish") {
		lines.push(`第 ${r.stageId} 阶 · 第 ${r.sessionId} 轮`);
		if (typeof r.baseProgress === "string" && typeof r.bonusProgress === "string") lines.push(`基础进度 ${displayAmount(r.baseProgress)} · 异象额外进度 ${displayAmount(r.bonusProgress)}`);
		lines.push(settlementProgressLine(r), `返还药力 ${displayAmount(r.refund)} · 药力余额 ${displayAmount(r.before)} → ${displayAmount(r.after)}`);
	} else if (r.action === "breakthrough") {
		if (r.promotionFailed) lines.push(`损失进度：${displayAmount(r.progressLost ?? "0")}`, `下次成功率：${r.nextPromotionSuccessRate}%`);
		else lines.push(`结余承接：${displayAmount(r.applied)}`);
		if (typeof r.overflow === "string") {
			const remaining = displayAmount(r.overflow);
			if (!standaloneAdvance || remaining !== "0") lines.push(`剩余留存：${remaining}`);
		}
	} else if (r.action === "start") {
		if (typeof r.gain === "string") lines.push(`本轮扣药力 ${displayAmount(r.cost, 0)} · 基础进度 ${displayAmount(r.gain)}`);
		lines.push(`药力 ${displayAmount(r.before)} → ${displayAmount(r.after)}`);
	}
	if ((r.action === "settle" || r.action === "breakthrough") && r.statsAfter && r.statsBefore) for (const [key, name] of statLabels) {
		const change = `${name} ${displayStat(key, r.statsBefore[key])} → ${displayStat(key, r.statsAfter[key])}`;
		lines.push(standaloneAdvance ? { bold: change } : change);
	}
	if (!standaloneAdvance) for (const item of r.items ?? []) lines.push(`${item.name} ×${item.quantity}`);
	return lines;
}
function quoteLines(q, action) {
	const lines = [q.message];
	if (action === "start") lines.push(`本轮扣药力 ${displayAmount(q.cost, 0)} · 基础进度 ${displayAmount(q.gain)} · 1 分钟收功`);
	if (action === "start") lines.push(`按基础进度预计本阶生效 ${displayAmount(q.applied)} · 本轮留存 ${displayAmount(q.overflow)}`);
	if (action === "breakthrough") lines.push(`第 ${q.stageId} 阶 → 第 ${q.targetStageId} 阶 · 承接结余 ${displayAmount(q.applied)} · 剩余留存 ${displayAmount(q.overflow)}`);
	if (action === "convert") lines.push(`转化所得药力 ${displayAmount(q.gain)}`);
	if (action === "start" || action === "convert") lines.push(`药力余额 ${displayAmount(q.before)} → ${displayAmount(q.after)}`);
	for (const item of q.items ?? []) lines.push(`${item.name} ×${item.quantity}${action === "convert" ? " · 单价 " + displayAmount(item.unitPower) + " 药力" : ""}`);
	return lines;
}
const omenTypes = [
	"回潮",
	"骨扣",
	"赤白",
	"同鸣",
	"结珠",
	"逆涌"
];
const statLabels = [
	["hp", "基础生命"],
	["physicalDefense", "基础物防"],
	["magicDefense", "基础法防"],
	["antiCritRate", "抗暴率"]
];

//#endregion
export { displayAmount, displayStat, historySummary, omenTypes, quoteLines, receiptLines, settlementProgressLine, statLabels };