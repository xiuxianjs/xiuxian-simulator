import { isPrivateEvent } from "../../utils/privateEvent.js";
import { buildBubble } from "../presentation/bubble.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { trackStage } from "../mwFeatureTrack.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import SpringScroll from "../../img/views/SpringScroll.js";
import { koiImages } from "./koiImages.js";
import { openingImages } from "./openingImages.js";
import { springMenu } from "./springMenu.js";
import { Format, ResultCode, onResponse, useEvent } from "alemonjs";
import { renderComponentIsHtmlToBuffer } from "jsxp";

//#region src/response/springFestival/res.ts
const original = /* @__PURE__ */ new Set([
	"/半月活动 商店",
	"/半月活动 商店 灵晶",
	"/半月活动 商店 道晶",
	"/半月活动 商店 仙玉",
	"/我的装备",
	"/半月活动 任务",
	"/我的优惠券",
	"/我的活动",
	"/新人狂欢",
	"/回归活动",
	"/上古遗珍",
	"/宗门活动",
	"/签到",
	"/垂钓",
	"/垂钓 鱼谱",
	"/商店",
	"/我的奇遇",
	"/我的灵宠",
	"/我的灵田",
	"/我的锻造",
	"/炼丹",
	"/秘境列表",
	"/妖塔",
	"/宗门活动 押镖",
	"/背包",
	"/背包 礼盒",
	"/礼包码 X2027",
	"/我的邮件"
]);
const validAction = (command) => typeof command === "string" && [...command].length <= 80 && (original.has(command) || /^\/新春 (?:接火|添火) [123] [a-f0-9]{24}$/u.test(command) || /^\/新春 (?:开街寻宝|吉签|领年货|灯火礼|领灯火礼|开街礼|传火)$/u.test(command) || /^\/新春(?: (?:锦鲤|鲤卡|传笺|补笺|收竿礼|灯谱|存谱|装点|同门|回执|灯谜|年画|落款|年报|存图|接力|邀约|署名邀约|九灯|年货|补齐|取消提醒|年街|图鉴|福利|节俗|旧事|参与|留灯|排演|选礼|预览)(?: \d{1,2}){0,2})?$/u.test(command) || /^\/新春 (?:确认|购买|提醒|发帖|承接) r1_[a-z0-9]+_ny[si]?_[a-z0-9]+_[a-f0-9]{24}$/u.test(command) || /^\/新春 (?:接笺|接帖|署名接帖|撤帖|再猜) [a-f0-9]{24}$/u.test(command));
const safeText = (s) => typeof s === "string" && s.length <= 300 && !/[\r\n<>@[\]{}]/u.test(s);
function parsePanel(value) {
	const row = value;
	if (!row || !safeText(row.title) || !Array.isArray(row.lines) || !row.lines.every(safeText) || !validAction(row.back) || !Array.isArray(row.buttons) || row.buttons.length > 9 || row.homeLinks !== void 0 && (!Array.isArray(row.homeLinks) || row.homeLinks.length > 5 || !row.homeLinks.every((b) => b && safeText(b.label) && /^\/新春 (锦鲤|接力|灯谱|同门|灯谜)$/u.test(b.command))) || row.fair !== void 0 && (!Array.isArray(row.fair) || row.fair.length !== 3 || !row.fair.every((b, i) => b && safeText(b.label) && b.command === [
		"/新春 开街寻宝",
		"/新春 吉签",
		"/新春 灯火礼"
	][i])) || row.welcome !== void 0 && (!row.welcome || !safeText(row.welcome.label) || row.welcome.command !== "/新春 开街礼") || row.header !== void 0 && (!Array.isArray(row.header) || row.header.length > 3) || ![...row.header ?? [], ...row.buttons].every((b) => b && safeText(b.label) && validAction(b.command))) return {
		title: "仙岁长歌",
		lines: ["说明：新春菜单已更新，请返回重新查看。"],
		buttons: [],
		back: "/新春"
	};
	if (row.opening && (typeof row.opening !== "string" || !Object.hasOwn(openingImages, row.opening))) return {
		...row,
		opening: void 0
	};
	return row;
}
function springSections(panel) {
	const { lines, rows } = springMenu(panel);
	const summary = [];
	const today = /^(时间|今日|今日已办)：/u;
	const progress = /^(进度|下一份|周礼|本周加赠)：/u;
	const priority = (line) => today.test(line) ? 0 : progress.test(line) ? 1 : /^(九灯可点|已点齐本期灯)/u.test(line) ? 2 : 3;
	if (panel.back === "/我的活动" && !panel.opening && !panel.koi) lines.sort((a, b) => priority(a) - priority(b));
	for (const line of lines) {
		const reward = /^((?:见面礼|奖励|周礼)：.+)、(精力丹×\d+、元力丹×\d+|精力丹和元力丹各.+)$/u.exec(line);
		const deadline = / · (\d{2}\.\d{2}) 截止$/u.exec(line);
		if (reward) summary.push(reward[1], "丹药：" + reward[2]);
		else if (deadline) summary.push({ bold: line.slice(0, deadline.index) }, "期限：" + deadline[1] + " 结束前可补办");
		else summary.push(/^(今日|今日已办|归渡|本周加赠|下一份|到账|签运)：/u.test(line) ? { bold: line } : line);
	}
	const sections = summary.length ? [{ lines: summary }] : [];
	for (const { action, introduction, heading } of rows) sections.push({
		plain: panel.back === "/我的活动",
		paragraph: !!heading && sections.length > (summary.length ? 1 : 0),
		title: heading,
		actionsFirst: true,
		actions: [{
			...action,
			autoEnter: false
		}],
		lines: [introduction]
	});
	return sections;
}
var res_default = onResponse(selects, async (event) => {
	const [, next] = useEvent();
	if (!/^[!！/#＃]?新春(?:\s|$)/u.test(event.MessageText.trim())) return next();
	const [message] = useMessage$1();
	const base = {
		bid: event.UserId,
		isPrivate: isPrivateEvent(event)
	};
	const loaded = await runRobotBusiness(event, "activity.spring", {}, parsePanel, next, async (reply) => {
		await message.send(buildBubble({
			...base,
			title: "仙岁长歌",
			sections: [{ lines: ["说明：" + reply.text] }],
			footer: [{
				label: "返回新春",
				command: "/新春",
				autoEnter: false
			}]
		}));
	}).catch(async () => {
		await message.send(buildBubble({
			...base,
			title: "仙岁长歌",
			sections: [{ lines: ["说明：结果暂未确认，请返回查看进度。"] }],
			footer: [{
				label: "返回新春",
				command: "/新春",
				autoEnter: false
			}]
		}));
		return { handled: true };
	});
	if (loaded.handled) return;
	const { title, lines, back, week, weeks, art, lamps } = loaded.data;
	if (art === "report") trackStage(event, "新春年报请求");
	if (art === "report" || art === "painting" || art === "street") {
		let rendered = false;
		let sent = false;
		try {
			const image = await renderComponentIsHtmlToBuffer(SpringScroll, { data: {
				art,
				title,
				lines,
				lamps: lamps ?? 0
			} }, { selector: "#root" });
			if (Buffer.isBuffer(image)) {
				rendered = true;
				const receipts = await message.send({ format: Format.create().addImage(image) });
				if (receipts.length && receipts.every((r) => r.code === ResultCode.Ok)) {
					sent = true;
					return;
				}
			}
		} catch {} finally {
			if (art === "report") {
				trackStage(event, "新春年报生成", rendered);
				if (rendered) trackStage(event, "新春年报长图发送", sent);
			}
		}
	}
	const { koi, opening } = loaded.data;
	const banner = typeof koi === "string" && Object.hasOwn(koiImages, koi) ? koiImages[koi] : opening ? {
		url: openingImages[opening],
		width: 1e3,
		height: 500
	} : void 0;
	const bubble = (image) => buildBubble({
		...base,
		title,
		image,
		sections: springSections(loaded.data),
		nav: week && weeks && weeks > 1 ? {
			current: week,
			total: weeks,
			command: "/新春 图鉴 {page}"
		} : void 0,
		footer: [{
			label: back === "/我的活动" ? "返回活动" : "返回",
			command: back,
			autoEnter: false
		}]
	});
	if (banner) try {
		if ((await message.send(bubble(banner))).some((r) => r.code === ResultCode.Ok)) return;
	} catch {}
	if (art === "report") {
		let delivered = false;
		try {
			const receipts = await message.send(bubble());
			delivered = receipts.length > 0 && receipts.every((r) => r.code === ResultCode.Ok);
		} finally {
			trackStage(event, "新春年报文字发送", delivered);
		}
		return;
	}
	await message.send(bubble());
});

//#endregion
export { res_default as default };