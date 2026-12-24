import { buildBubble } from "./bubble.js";
import { rewardLine } from "./format.js";

//#region src/response/presentation/presets.ts
/** 列表页：每个条目一个引用块，页面级分页与页脚由调用方给出。 */
const listBubble = (input) => {
	return buildBubble({
		...input,
		sections: input.items
	});
};
/** 详情页：按分组拆引用块，页面级操作放页脚。 */
const detailBubble = (input) => {
	return buildBubble({
		...input,
		sections: input.groups
	});
};
/** 确认页：保留旧有代价样式，也支持用 risks 分开显示消耗与风险。 */
const confirmBubble = (input) => {
	const sections = [{
		title: "目标",
		lines: [...input.target, ...input.changes ?? []]
	}, {
		title: input.risks === void 0 ? "代价" : "确认",
		lines: input.risks === void 0 ? (input.costs?.length ? input.costs : ["确认后立即结算，不可撤销"]).map((line) => `⚠️ ${line}`) : [...input.costs ?? [], ...input.risks.map((line) => `⚠️ ${line}`)],
		actions: input.actionsInFooter ? void 0 : input.actions
	}];
	const footer = input.actionsInFooter ? [...input.actions, input.back] : [input.back];
	return buildBubble({
		isPrivate: input.isPrivate,
		bid: input.bid,
		mention: input.mention,
		title: input.title,
		sections,
		footer,
		bar: input.bar
	});
};
/** 结果页：状态徽章放标题，所得统一 `🎁 获得：` 行。 */
const resultBubble = (input) => {
	const lines = [...input.lines, ...input.rewards && input.rewards.length > 0 ? [rewardLine(input.rewards)] : []];
	return buildBubble({
		isPrivate: input.isPrivate,
		bid: input.bid,
		mention: input.mention,
		title: input.title,
		status: input.status,
		sections: [{
			lines,
			actions: input.actions
		}],
		footer: input.footer,
		bar: input.bar
	});
};
/** 错误/拒绝：徽章 ❌，一行原因，能安全重试时才给重试按钮。 */
const errorBubble = (input) => buildBubble({
	isPrivate: input.isPrivate,
	bid: input.bid,
	mention: input.mention,
	title: input.title,
	status: "fail",
	sections: [{
		lines: [input.reason],
		actions: input.actions
	}],
	footer: input.footer,
	bar: input.bar
});
/** 主动通知：正文原样，来源按钮 + 我的通知；不挂全局键盘。 */
const noticeBubble = (input) => buildBubble({
	isPrivate: input.isPrivate,
	bid: input.bid,
	mention: input.mention,
	title: input.title,
	sections: [{
		title: input.heading,
		lines: input.actions && input.actions.length > 0 && input.lines.length > 0 ? [...input.lines, ""] : input.lines,
		actions: input.actions
	}],
	bar: false
});

//#endregion
export { confirmBubble, detailBubble, errorBubble, listBubble, noticeBubble, resultBubble };