//#region src/response/bodyTraining/model.ts
function amountParts(value) {
	const match = /^(\d+)(?:\.(\d+)|\/(\d+))?$/.exec(String(value));
	if (!match) return;
	const fractional = match[2] ?? "";
	const numerator = BigInt(match[1] + fractional);
	const denominator = fractional ? 10n ** BigInt(fractional.length) : BigInt(match[3] || "1");
	return denominator > 0n ? {
		numerator,
		denominator
	} : void 0;
}
function roundAmount(numerator, denominator) {
	return (numerator + denominator / 2n) / denominator;
}
function displayAmount(value) {
	const parts = amountParts(value);
	return parts ? roundAmount(parts.numerator, parts.denominator).toLocaleString("zh-CN") : "—";
}
function displayProgress(progress, overflow, limit) {
	const current = amountParts(progress);
	const carried = amountParts(overflow ?? "0");
	const max = displayAmount(limit);
	if (!current || !carried) return `${displayAmount(progress)}/${max}`;
	return `${roundAmount(current.numerator * carried.denominator + carried.numerator * current.denominator, current.denominator * carried.denominator).toLocaleString("zh-CN")}/${max}`;
}
function displayStat(key, value) {
	const parts = amountParts(value);
	if (!parts) return "—";
	if (key === "antiCritRate") {
		const points = parts.numerator * 100n;
		if (points > 0n && points < parts.denominator) return "<0.01%";
		const hundredths = roundAmount(points, parts.denominator);
		const whole = (hundredths / 100n).toLocaleString("zh-CN");
		const fractional = (hundredths % 100n).toString().padStart(2, "0").replace(/0+$/, "");
		return fractional ? `${whole}.${fractional}%` : `${whole}%`;
	}
	return (parts.numerator / parts.denominator).toLocaleString("zh-CN");
}
const actionNames = {
	convert: "转化药力",
	start: "开始淬炼",
	settle: "收功",
	breakthrough: "突破",
	reserve: "预留原料"
};
function historySummary(r) {
	const name = actionNames[r.action] ?? "行功记录";
	const unit = r.progressUnit === "standard-power" ? "进度" : "旧版进度";
	if (r.action === "start") {
		if (r.settlement?.action === "settle") return `淬炼 · 扣 ${displayAmount(r.cost)} 药力 · 得 ${displayAmount(r.settlement.gain)} 进度`;
		return `${name} · 扣 ${displayAmount(r.cost)} 药力`;
	}
	if (r.action === "settle") return `${name} · 得 ${displayAmount(r.gain)} ${unit}`;
	if (r.action === "convert") return `${name} · 得 ${displayAmount(r.gain)} 药力`;
	if (r.promotionFailed) return `晋级失败 · 损失 ${displayAmount(r.progressLost ?? "0")} 进度`;
	if (r.action === "breakthrough" && r.majorPromotion) return "晋级";
	return name;
}
function receiptLines(r, standaloneAdvance = false) {
	if (r.action === "convert") return [
		...(r.items ?? []).map((item) => `已消耗 ${item.name} ×${item.quantity}`),
		`获得药力：${displayAmount(r.gain)}`,
		`药力 ${displayAmount(r.before)} → ${displayAmount(r.after)}`
	];
	if (r.action === "start" && r.settlement?.action === "settle") return [
		`消耗药力 ${displayAmount(r.cost)}`,
		`药力余额 ${displayAmount(r.before)} → ${displayAmount(r.settlement.after)}`,
		...receiptLines(r.settlement)
	];
	const settled = r.action === "settle" || r.action === "finish";
	const spent = r.promotionFailed && r.items?.length ? r.items.map((item) => `${item.name} ×${item.quantity}`).join("、") : void 0;
	const lines = settled ? [] : [spent ? `已消耗 ${spent}` : r.message];
	if (!r.progressUnit && [
		"start",
		"settle",
		"finish",
		"breakthrough"
	].includes(r.action)) lines.push("此笔进度按当时的旧版单位记录。");
	if (settled) {
		lines.push(`实得进度 ${displayAmount(r.gain)}`);
		const refund = displayAmount(r.refund);
		if (refund !== "0" && refund !== "—") lines.push(`返还药力 ${refund} · 药力余额 ${displayAmount(r.before)} → ${displayAmount(r.after)}`);
	} else if (r.action === "breakthrough" && r.promotionFailed) lines.push(`损失进度：${displayAmount(r.progressLost ?? "0")}`, `下次成功率：${r.nextPromotionSuccessRate}%`);
	else if (r.action === "start") {
		if (typeof r.gain === "string") lines.push(`本轮扣药力 ${displayAmount(r.cost)} · 基础进度 ${displayAmount(r.gain)}`);
		lines.push(`药力 ${displayAmount(r.before)} → ${displayAmount(r.after)}`);
	}
	if ((r.action === "settle" || r.action === "breakthrough") && r.statsAfter && r.statsBefore) for (const [key, name] of statLabels) {
		const change = `${name} ${displayStat(key, r.statsBefore[key])} → ${displayStat(key, r.statsAfter[key])}`;
		lines.push(standaloneAdvance ? { bold: change } : change);
	}
	if (!standaloneAdvance && !spent) for (const item of r.items ?? []) lines.push(`${item.name} ×${item.quantity}`);
	return lines;
}
function quoteLines(q, action) {
	if (action === "breakthrough") {
		const lines = q.fromStageLabel && q.toStageLabel ? [`${q.fromStageLabel} → ${q.toStageLabel}`] : [q.message, `第 ${q.stageId} 阶 → 第 ${q.targetStageId} 阶`];
		if (q.promotionSuccessRate !== void 0) lines.push(`当前成功率：${q.promotionSuccessRate}%`);
		if (q.items?.length) lines.push(`消耗 ${q.items.map((item) => `${item.name} ×${item.quantity}`).join("、")}`);
		return lines;
	}
	const lines = [q.message];
	if (action === "start") lines.push(`本轮扣药力 ${displayAmount(q.cost)} · 基础进度 ${displayAmount(q.gain)}`);
	if (action === "convert") lines.push(`转化所得药力 ${displayAmount(q.gain)}`);
	if (action === "start" || action === "convert") lines.push(`药力余额 ${displayAmount(q.before)} → ${displayAmount(q.after)}`);
	for (const item of q.items ?? []) lines.push(`${item.name} ×${item.quantity}${action === "convert" ? " · 单价 " + displayAmount(item.unitPower) + " 药力" : ""}`);
	return lines;
}
const statLabels = [
	["hp", "基础生命"],
	["physicalDefense", "基础物防"],
	["magicDefense", "基础法防"],
	["antiCritRate", "抗暴率"]
];

//#endregion
export { displayAmount, displayProgress, displayStat, historySummary, quoteLines, receiptLines, statLabels };