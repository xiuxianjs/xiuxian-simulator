import { FormatGui, createQuoteMarkdown } from "../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseCheckInView } from "../../../api/bot/checkin-view.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { routine } from "../../taskPanel/routine.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/signIn/calendar/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const args = e.MessageText.replace(/^\/?签到(?:日历|概览)/, "").trim().split(/\s+/);
	const scopes = {
		日常: "daily",
		日期: "dates",
		累计: "milestones",
		新人: "newcomer",
		活动: "event",
		狂欢: "carnival",
		时段: "celestial"
	};
	const scope = e.MessageText.includes("签到概览") ? "overview" : scopes[args[0]] ?? "daily";
	const page = /^\d+$/.test(args[1] ?? "") ? Math.min(Number(args[1]), 100) : 0;
	const overview = scope === "overview" || scope === "event";
	const base = scope === "overview" ? "/签到概览" : `/签到日历 ${scopes[args[0]] ? args[0] : "日常"}`;
	const refresh = (current) => ({
		label: "刷新",
		command: current ? `${base} ${current}` : base
	});
	const back = {
		label: "返回签到概览",
		command: "/签到概览"
	};
	const frame = {
		isPrivate: e.isPrivate ?? false,
		bid: e.UserId
	};
	const feedback = (text) => message.send(FormatGui({
		...frame,
		title: overview ? "签到概览" : "签到日历",
		content: Format.createMarkdown().addText(`状态：加载失败\n${text}`),
		footer: [[refresh(page)], ...overview ? [] : [[back]]]
	}));
	try {
		const loaded = await runRobotBusiness(e, "checkin.view", {
			scope,
			page
		}, parseCheckInView, next, async (reply) => {
			await feedback(reply.text);
		});
		if (loaded.handled) return;
		const view = loaded.data;
		const md = Format.createMarkdown();
		const header = overview ? [] : [
			"日常",
			"日期",
			"累计",
			"新人",
			"时段",
			"狂欢"
		].map((alias) => ({
			label: alias,
			command: `/签到日历 ${alias}`,
			selected: scopes[alias] === scope
		}));
		const tabs = new Set(header.map((tab) => tab.command));
		for (const block of view.blocks) md.addBlockquote(createQuoteMarkdown(block.text.split("\n"), block.buttons.filter((button) => !tabs.has(button.command))));
		const nav = view.page && view.pages ? {
			current: view.page,
			total: view.pages,
			command: `${base} {page}`,
			autoEnter: false
		} : void 0;
		const signIns = /* @__PURE__ */ new Set([
			"/签到",
			"/日常签到",
			"/新人签到",
			"/登仙台签到",
			"/初入仙途签到",
			"/新人狂欢签到"
		]);
		const actions = view.buttons.filter((button) => {
			const paging = nav && ["上一页", "下一页"].includes(button.label);
			return !signIns.has(button.command) && button.command !== back.command && !paging;
		});
		if (view.buttons.some((button) => signIns.has(button.command))) actions.unshift(routine);
		const footer = [actions, [refresh(view.page ?? page)]];
		if (!overview || view.buttons.some((button) => button.command === back.command)) footer.push([back]);
		await message.send(FormatGui({
			...frame,
			title: nav ? view.title.replace(/ · (?:日期奖励 )?\d+\/\d+$/, "") : view.title,
			header,
			content: md,
			nav,
			footer
		}));
	} catch {
		await feedback("请刷新重试。");
	}
});

//#endregion
export { res_default as default };