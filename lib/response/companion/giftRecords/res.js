import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { FormatGui } from "../../../utils/messageHelper.js";
import { section } from "../../presentation/sections.js";
import { listBubble } from "../../presentation/presets.js";
import { formatGameTime } from "../../../utils/gameTime.js";
import { getCommandBusinessErrorMessage } from "../../../utils/commandError.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from "../../middlewareReply.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseRobotGiftRecords } from "../../../api/bot/companion-robot-query.js";
import { backToCompanion } from "../queryView.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/companion/giftRecords/res.ts
const parseQuery = (text) => {
	const match = (text ?? "").trim().match(/^[!！/#＃]?赠礼记录(?:\s+(送出|收到))?(?:\s+(\d+))?\s*$/);
	const mode = match?.[1] === "送出" ? "send" : match?.[1] === "收到" ? "receive" : "all";
	const page = match?.[2] ? Math.max(1, Number(match[2])) : 1;
	return {
		mode,
		page: Number.isFinite(page) ? Math.floor(page) : 1
	};
};
const buildFilterButtons = (mode) => [
	{
		label: "全部",
		selected: mode === "all",
		command: "/赠礼记录"
	},
	{
		label: "送出",
		selected: mode === "send",
		command: "/赠礼记录 送出"
	},
	{
		label: "收到",
		selected: mode === "receive",
		command: "/赠礼记录 收到"
	}
];
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const text = (e.MessageText ?? "").trim();
	if (!/^[!！/#＃]?赠礼记录(?:\s+(送出|收到))?(?:\s+\d+)?\s*$/.test(text)) return next();
	const query = parseQuery(text);
	const prefix = query.mode === "all" ? "/赠礼记录" : query.mode === "send" ? "/赠礼记录 送出" : "/赠礼记录 收到";
	const frame = {
		isPrivate: isPrivateEvent(e),
		bid: e.UserId,
		title: "赠礼记录"
	};
	const header = buildFilterButtons(query.mode);
	const back = [{
		label: "返回好友",
		command: "/我的好友"
	}, backToCompanion];
	const refresh = (page, failed = false) => ({
		label: failed ? "重试" : "刷新",
		command: prefix + " " + (Number.isSafeInteger(page) && page > 0 ? page : 1)
	});
	const renderFailure = async (reply) => {
		const locked = reply.buttons.some((button) => button.command === "/我的境界") || /需达到.+后开放/.test(reply.text);
		const md = Format.createMarkdown().addBlockquote(section({ lines: [locked ? "状态：赠礼记录尚未开放。" : "状态：记录加载失败。", reply.text] }));
		if (reply.quote) md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
		appendMiddlewareBlocks(md, reply.blocks);
		appendMiddlewareAdvice(md, reply.advice);
		await message.send(FormatGui({
			...frame,
			header,
			content: md,
			footer: [[...reply.buttons.filter((button) => !back.some((action) => action.command === button.command)), ...locked ? [] : [refresh(query.page, true)]], back]
		}));
	};
	try {
		const response = await runRobotBusiness(e, "companion.gift-records", {
			mode: query.mode,
			page: String(query.page)
		}, (data) => parseRobotGiftRecords(data, query.mode), next, adviceRenderer(renderFailure), void 0, async (error) => {
			const reason = getCommandBusinessErrorMessage(error);
			if (reason === void 0) return false;
			await renderFailure({
				title: frame.title,
				heading: "",
				text: reason,
				buttons: [],
				advice: []
			});
			return true;
		});
		if (response.handled) return;
		const data = response.data;
		const uid = e.uid;
		const items = data.rows.map((row) => {
			const sent = row.senderUid === uid;
			const targetId = sent ? row.receiverUid : row.senderUid;
			const targetName = sent ? row.receiverName : row.senderName;
			return {
				title: targetName === `#${targetId}` ? "道友" : targetName,
				id: targetId,
				suffix: sent ? "· 收礼人" : "· 赠礼人",
				lines: [
					"状态：" + (sent ? "已送出" : "已收到") + " · " + row.relationText + (row.premium ? " · 珍礼" : ""),
					"时间：" + formatGameTime(row.created_at),
					"礼物：" + row.giftName + " ×" + row.quantity,
					"灵契：+" + row.intimacyGained,
					"赠礼方同心值：+" + row.tongxinGained
				]
			};
		});
		await message.send(listBubble({
			...frame,
			title: data.title,
			header,
			items: [{ lines: [data.rows.length ? "状态：已加载赠礼记录。" : "状态：暂无赠礼记录。", ...data.rows.length ? [] : ["说明：可从好友页或赠送页进入赠礼流程。"]] }, ...items],
			nav: data.totalPages > 1 ? {
				current: data.currentPage,
				total: data.totalPages,
				count: data.total,
				command: data.cmdPrefix + " {page}"
			} : void 0,
			footer: [[refresh(data.currentPage), {
				label: "赠送礼物",
				command: "/赠送"
			}], back]
		}));
	} catch {
		await renderFailure({
			title: frame.title,
			heading: "",
			text: "查看赠礼记录失败，请稍后再试",
			buttons: [],
			advice: []
		});
	}
});

//#endregion
export { res_default as default };