import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseRobotTaskPanel } from "../../../api/bot/task-panel-view.js";
import { parseCheckInHub } from "../../../api/bot/checkin-hub.js";
import { parseRobotGuildMilestonesClaimAll } from "../../../api/bot/guild-claims-robot-query.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseRobotActivityClaimAll } from "../../../api/bot/activity-points-robot.js";
import { errandsBubble, receiptFooter } from "../errands.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/taskPanel/daily/res.ts
const record = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const compact = (message) => message.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).join(" · ");
function receipt(value) {
	const data = record(value);
	const done = [];
	const issues = [];
	const unavailable = [];
	const notes = [];
	let miningBlocked = false;
	function step(partValue, label, read) {
		const part = record(partValue);
		if (part.state === "unavailable") {
			unavailable.push(label);
			return;
		}
		if (part.state === "empty") return;
		if (part.state !== "settled") {
			issues.push(label + (part.state === "notRun" ? "未执行" : "结果待核对"));
			return;
		}
		try {
			read(record(part.receipt));
		} catch {
			issues.push(label + "结果待核对");
		}
	}
	step(data.checkin, "签到", (item) => {
		const entries = parseCheckInHub(item);
		const signed = [];
		const previous = [];
		const skipped = [];
		if (!entries.length) issues.push("签到结果待核对");
		for (const entry of entries) {
			const message = entry.message.trim();
			if (entry.status === "error") issues.push(entry.name + " · " + (message || "签到失败"));
			else if (entry.status === "skip") {
				if (/^(今日已签到|已签|已签到|今日已完成新人签到|你今天已经签到过了|当前时段已签到|当前签到奖励已领取|该签到奖励已领取|全部奖励已领取)/.test(message)) previous.push(entry.name.replace(/签到$/, "") || entry.name);
				else skipped.push(entry.name + "：" + message);
			} else if (message === "签到成功") signed.push(entry.name.replace(/签到$/, "") || entry.name);
			else {
				const detail = message.replace(/^签到成功（累计(\d+)天）([\s\S]*)\n本月累计\1天(?=\n|$)/, "累计$1天$2").replace(/^签到成功（([^）]+)）/, "$1").replace(/^签到成功，/, "").replace(/^签到成功\n/, "").replace("今日奖励：暂无配置奖励\n本月暂无累计奖励配置", "今日及累计奖励未配置").replace(/^今日奖励：暂无配置奖励$/gm, "今日未配置奖励").replace(/(个人贡献点|宗门声望)增加(\d+)/g, "$1+$2").replace(/^获得：/gm, "").replace(/^🎁 /gm, "");
				done.push(entry.name + "：" + (compact(detail) || "已签"));
			}
		}
		if (signed.length) done.push("签到成功：" + signed.join("、"));
		if (previous.length) notes.push("已签：" + previous.join("、"));
		if (skipped.length) notes.push(`签到跳过 ${skipped.length} 项`, ...skipped);
	});
	const beforeLease = issues.length;
	if (data.lease !== void 0) step(data.lease, "灵脉租契", ({ days, spiritCrystal }) => {
		if (typeof days !== "number" || !Number.isSafeInteger(days) || days < 1 || typeof spiritCrystal !== "number" || !Number.isSafeInteger(spiritCrystal) || spiritCrystal < 1) {
			issues.push("灵脉租契结果待核对");
			return;
		}
		done.push(`灵脉租契 ${days} 天：灵晶 ×${spiritCrystal.toLocaleString("zh-CN")}`);
	});
	const checkLease = issues.length > beforeLease;
	step(data.plots, "灵田", (item) => {
		if (typeof item.message !== "string" || !item.message.trim()) {
			issues.push("灵田结果待核对");
			return;
		}
		if (item.message === "浇灌：结果未获确认\n除虫：结果未获确认\n除草：结果未获确认\n请核对灵田和记录，不重复整批操作。") {
			issues.push("灵田浇灌、除虫、除草结果待核对，请勿重复办理。");
			return;
		}
		const care = [];
		for (const line of item.message.split(/\r?\n/).map((line) => line.trim())) {
			if (!line || ["收割：暂无成熟灵植", "灵田无须照料。"].includes(line)) continue;
			if (/未获确认|请核对|失败/.test(line) || /^(浇灌|除虫|除草|收割)：/.test(line) && !/^.+：\d+ 项$/.test(line)) issues.push("灵田 · " + line);
			else care.push(line.replace(/^(浇灌|除虫|除草)：(\d+) 项$/, "$1 $2 项").replace(/^结果：/, ""));
		}
		if (care.length) done.push("灵田" + (care.length === 1 && /^(浇灌|除虫|除草) /.test(care[0]) ? "" : "：") + care.join(" · "));
	});
	if (data.mining !== void 0) step(data.mining, "宗门采矿", (item) => {
		if (item.outcome !== "settled" && item.outcome !== "capacity" || typeof item.message !== "string" || !item.message.trim()) {
			issues.push("宗门采矿结果待核对");
			return;
		}
		miningBlocked = item.outcome === "capacity";
		if (miningBlocked) {
			issues.push("采矿暂未结算：" + item.message);
			return;
		}
		const detail = item.message.replace(/^采矿完成！\n/, "").replace(/未满1小时的(\d+)分钟已累积，继续采矿中\.\.\./, "继续采矿，已累积$1分钟").replace("采矿周任务已完成，个人灵石", "周任务个人灵石");
		done.push("采矿：" + compact(detail));
	});
	step(data.activity, "个人活跃", (item) => {
		for (const [period, label] of [["daily", "日常活跃"], ["weekly", "周常活跃"]]) step(item[period], label, (raw) => {
			const result = parseRobotActivityClaimAll(raw);
			const format = (items) => items.map((r) => `${r.name}×${r.amount}`).join("、");
			if (result.partial) issues.push(label + "部分已领，" + (result.error ?? "请核对剩余奖励"));
			if (result.taskRewards.length) done.push(label + "任务：" + format(result.taskRewards));
			for (const tier of result.claimed) done.push(`${label} ${tier.requiredPoints}点：${format(tier.rewards)}`);
		});
	});
	step(data.guild, "宗门活跃", (item) => {
		for (const [period, label] of [["daily", "宗门日常"], ["weekly", "宗门周常"]]) step(item[period], label, (raw) => {
			const result = parseRobotGuildMilestonesClaimAll(raw);
			if (!result.claimed.length) {
				issues.push(label + "结果待核对");
				return;
			}
			if (result.partial) issues.push(label + "部分已领，" + (result.message.match(/剩余领取失败：(.+)/)?.[1] ?? "请核对剩余奖励"));
			for (const tier of result.claimed) done.push(`${label} ${tier.threshold}点：${tier.description.trim() || "已领取，明细未返回"}`);
		});
	});
	step(data.newcomer, "新人历练", (item) => {
		const { claimedCount, spiritCrystal, vipExpYuan } = item;
		if (typeof claimedCount !== "number" || claimedCount < 1 || typeof spiritCrystal !== "number" || typeof vipExpYuan !== "number" || ![
			claimedCount,
			spiritCrystal,
			vipExpYuan
		].every((n) => Number.isSafeInteger(n) && n >= 0)) {
			issues.push("新人历练结果待核对");
			return;
		}
		const rewards = [spiritCrystal && "灵晶×" + spiritCrystal, vipExpYuan && "VIP经验+" + vipExpYuan].filter(Boolean);
		done.push(`新人历练已领 ${claimedCount} 项` + (rewards.length ? "：" + rewards.join("、") : ""));
	});
	const remaining = record(data.remaining);
	let panel;
	if (remaining.state === "settled") try {
		const view = parseRobotTaskPanel(remaining.receipt);
		if (view.errands) panel = view;
	} catch {}
	if (!panel) {
		if (remaining.state === "unavailable") unavailable.push("待办");
		else issues.push("剩余待办暂未查到，请只刷新待办核对。");
	}
	const spring = record(data.spring);
	const lines = (value) => Array.isArray(value) ? value.filter((line) => typeof line === "string" && line.length > 0) : [];
	const gifts = lines(spring.lines);
	const pending = lines(spring.pending);
	if (pending.length) issues.push(pending.join("、") + "待核对 · 已到账部分可查回执");
	const incomplete = issues.length > 0 || unavailable.length > 0;
	const status = done.length || gifts.length ? incomplete ? "部分完成" : "全部完成" : issues.length ? "结果待核对" : "暂无可领";
	const sections = [];
	if (issues.length) sections.push({
		title: "未完成或待核对",
		lines: issues,
		actions: [...checkLease ? [{
			label: "核对租契",
			command: "/我的权益 灵脉租契"
		}] : [], ...pending.length ? [{
			label: "核对新春",
			command: "/新春 福利"
		}] : []]
	});
	if (done.length) sections.push({
		title: "已办理及领取奖励",
		lines: done
	});
	else if (!gifts.length && !issues.length && !unavailable.length) notes.push("本次无新增领取");
	if (gifts.length) sections.push({
		title: "新春福利",
		lines: gifts.flatMap((line) => line.split("\n").flatMap((part) => {
			const entries = part.split("、");
			if (entries.length < 4 || !entries.every((entry) => entry.includes("×"))) return [part];
			return entries.reduce((rows, entry) => {
				const last = rows.at(-1);
				if (last && last.length + entry.length < 21) rows[rows.length - 1] = last + "、" + entry;
				else rows.push(entry);
				return rows;
			}, []);
		})),
		...!pending.length ? { actions: [{
			label: "新春活动",
			command: "/新春"
		}] } : {}
	});
	if (notes.length) sections.push({
		plain: true,
		lines: [notes.join(" · ")]
	});
	if (unavailable.length) sections.push({
		plain: true,
		lines: ["未开放或不适用：" + unavailable.join("、")]
	});
	return {
		sections,
		status,
		panel,
		miningBlocked
	};
}
var res_default = onResponse(selects, async (e) => {
	if (!/^[!！/#＃]?一键日常$/.test(e.MessageText?.trim() ?? "")) return;
	const [message] = useMessage$1(e);
	const [, next] = useEvent();
	const frame = {
		bid: e.UserId,
		isPrivate: e.isPrivate ?? false
	};
	const show = (sections) => message.send(buildBubble({
		...frame,
		title: "一键日常",
		sections,
		footer: receiptFooter
	}));
	const result = await runRobotBusiness(e, "checkin.routine", { bubbleOnly: true }, receipt, next, async (reply) => {
		await show([{ lines: ["状态：结果待核对", reply.text] }]);
	}).catch(() => null);
	if (!result) {
		await show([{ lines: ["状态：结果待核对", "办理结果待核对，请先查看待办和原回执，避免重复提交。"] }]);
		return;
	}
	if (!result.handled) {
		const { sections, status, panel, miningBlocked } = result.data;
		if (panel) await message.send(errandsBubble(panel, 1, frame, {
			sections,
			status
		}, miningBlocked));
		else await show([{
			plain: true,
			lines: ["状态：" + status]
		}, ...sections]);
	}
});

//#endregion
export { res_default as default };