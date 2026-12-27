import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseRobotTaskPanel } from "../../../api/bot/task-panel-view.js";
import { parseCheckInHub } from "../../../api/bot/checkin-hub.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { combinedReceipt } from "../../activityPoints/rewardReceipt.js";
import { periodReceipt } from "../../guild/rewardReceipt.js";
import { errands, errandsBubble } from "../errands.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/taskPanel/daily/res.ts
const record = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
function receipt(value) {
	const data = record(value);
	const sections = [];
	const issues = [];
	const skipped = [];
	let miningBlocked = false;
	function step(key, label, read) {
		const part = record(data[key]);
		if (part.state === "unavailable" || part.state === "empty") {
			skipped.push(label + (part.state === "empty" ? "暂无可领" : "未开放或不适用"));
			return;
		}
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
	step("checkin", "签到", (item) => {
		const entries = parseCheckInHub(item);
		const lines = [];
		if (!entries.length) issues.push("签到结果待核对");
		for (const entry of entries) if (entry.status === "done") lines.push(entry.name + " · " + entry.message);
		else if (entry.status === "error") issues.push(entry.name + " · " + entry.message);
		else skipped.push(entry.name);
		if (lines.length) sections.push({
			title: "签到",
			lines
		});
	});
	step("plots", "灵田", (item) => {
		if (typeof item.message !== "string" || !item.message.trim()) {
			issues.push("灵田结果待核对");
			return;
		}
		sections.push({
			title: "灵田打理",
			lines: [item.message]
		});
	});
	if (data.mining !== void 0 && record(data.mining).state !== "empty") step("mining", "宗门采矿", (item) => {
		if (item.outcome !== "settled" && item.outcome !== "capacity" || typeof item.message !== "string" || !item.message.trim()) {
			issues.push("宗门采矿结果待核对");
			return;
		}
		miningBlocked = item.outcome === "capacity";
		sections.push({
			title: miningBlocked ? "宗门采矿 · 暂未结算" : "宗门采矿",
			lines: [item.message]
		});
	});
	step("activity", "个人活跃", (item) => {
		sections.push(...combinedReceipt(item));
	});
	step("guild", "宗门活跃", (item) => {
		sections.push(periodReceipt("宗门日常", item.daily), periodReceipt("宗门周常", item.weekly));
	});
	step("newcomer", "新人历练", (item) => {
		const { claimedCount, spiritCrystal, vipExpYuan } = item;
		if (typeof claimedCount !== "number" || claimedCount < 1 || typeof spiritCrystal !== "number" || typeof vipExpYuan !== "number" || ![
			claimedCount,
			spiritCrystal,
			vipExpYuan
		].every((n) => Number.isSafeInteger(n) && n >= 0)) {
			issues.push("新人历练结果待核对");
			return;
		}
		sections.push({
			title: "新人历练",
			lines: [
				`已领 ${claimedCount} 项`,
				...spiritCrystal ? ["灵晶×" + spiritCrystal] : [],
				...vipExpYuan ? ["VIP经验+" + vipExpYuan] : []
			]
		});
	});
	if (issues.length) sections.unshift({
		title: "待核对",
		lines: issues
	});
	if (skipped.length) sections.push({
		plain: true,
		lines: ["跳过 · " + skipped.join("、")]
	});
	const remaining = record(data.remaining);
	if (remaining.state === "settled") try {
		const panel = parseRobotTaskPanel(remaining.receipt);
		if (panel.errands) return {
			sections,
			panel,
			miningBlocked
		};
	} catch {}
	sections.push({ lines: [remaining.state === "unavailable" ? "待办尚未开放。" : "剩余待办暂未查到，请只刷新待办核对。"] });
	return { sections };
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
		footer: [errands]
	}));
	const result = await runRobotBusiness(e, "checkin.routine", {}, receipt, next, async (reply) => {
		await show([{ lines: [reply.text] }]);
	}).catch(() => null);
	if (!result) {
		await show([{ lines: ["办理结果待核对，请先查看待办和原回执，避免重复提交。"] }]);
		return;
	}
	if (!result.handled) {
		const { sections, panel, miningBlocked } = result.data;
		if (panel) await message.send(errandsBubble(panel, 1, frame, sections, miningBlocked));
		else await show(sections);
	}
});

//#endregion
export { res_default as default };