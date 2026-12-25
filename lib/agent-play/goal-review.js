import { authorizedEvent } from "../expose/access.js";
import { isStorylineRewardRequest, playPlanning } from "./play-planning.js";
import { Expose, ExposeError } from "alemonjs";

//#region src/agent-play/goal-review.ts
function describePath(name, path, eligible, experience) {
	const missing = path.materialsHidden ? [] : (path.materials ?? []).filter((m) => !m.sufficient).map((m) => `${m.itemName}还缺${Math.max(0, m.requiredQuantity - m.currentQuantity)}`);
	const threshold = path.nextRealm ? `到${path.nextRealm.name}还差${Math.max(0, path.requiredExp - experience)}修为` : "";
	return [
		name + (eligible ? "满足当前条件" : "暂不可用"),
		threshold,
		...missing,
		path.message
	].filter(Boolean).join("，");
}
async function reviewGoal(request, refresh, ctx) {
	if (!authorizedEvent(ctx).IsPrivate) throw new ExposeError("FORBIDDEN", "目标仅在本人私聊中复盘");
	const client = Expose.create();
	const protocol = "xiuxian.player.v1";
	const actions = client.list(protocol).find((item) => item.name === ctx.provider)?.actions ?? {};
	const [plan] = playPlanning(request, new Set(Object.keys(actions)));
	if (!plan) return {
		title: "",
		steps: [],
		summary: "",
		next: ""
	};
	const goal = {
		title: plan.title,
		steps: plan.steps.map((step) => step.purpose)
	};
	if (!refresh) return {
		...goal,
		summary: "",
		next: ""
	};
	const read = async (action) => {
		const result = await client.call(protocol, ctx.provider, action, {}, {
			signal: ctx.signal,
			timeoutMs: 8e3
		});
		if (!result.ok) throw new ExposeError("HANDLER_FAILED", "本轮目标状态未核实");
		return result.data;
	};
	if (plan.id === "scheduled-harvest") {
		const cave = await read("get_cave");
		return {
			...goal,
			summary: `已种植 ${cave.plantedCount}，成熟 ${cave.matureCount}，异常 ${cave.abnormalCount}。`,
			next: "请核对具体地块及预约时间。目标记录不会自动采收，实际预约须另行确认。"
		};
	}
	if (plan.id === "claim-rewards") {
		if (isStorylineRewardRequest(request) || !/签到|每日|日常/u.test(request)) return {
			...goal,
			summary: "尚未查询具体奖励。",
			next: "请按原目标核对奖励来源和范围，主线宝箱需指定章节及宝箱。"
		};
		const check = await read("get_checkin_status");
		return {
			...goal,
			summary: check.daily.signed ? "今日普通签到已完成。" : check.daily.available ? "今日普通签到可用。" : "今日普通签到暂不可用。",
			next: "这里只核对普通签到。活跃、任务和其他奖励仍需分别查询。"
		};
	}
	const current = await read("get_realm");
	return {
		...goal,
		...realmProgress(current)
	};
}
function realmProgress(current) {
	const { realm, experience, breakthrough, promotion } = current;
	return {
		summary: [
			`当前${realm.name}，修为 ${experience}。`,
			describePath("突破", breakthrough, breakthrough.canBreak, experience),
			describePath("晋升", promotion, promotion.canPromote, experience)
		].join("\n"),
		next: breakthrough.canBreak ? "先核对突破材料和风险，再决定是否突破。" : promotion.canPromote ? "请先核对晋升概率、材料及渡劫要求。" : "先按缺口核对材料来源与可用修行方式，再选择下一步。"
	};
}

//#endregion
export { realmProgress, reviewGoal };