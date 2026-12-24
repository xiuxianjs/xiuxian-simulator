import { FormatGui, createQuoteMarkdown } from "./messageHelper.js";
import { section } from "../response/presentation/sections.js";
import { parseGameTime } from "./gameTime.js";
import { Format } from "alemonjs";

//#region src/utils/flyMailPresentation.ts
const flyMailLabels = {
	friend: "好友飞信",
	master: "师门飞信",
	guild: "宗门飞信",
	companion: "道侣飞信",
	team: "队伍飞信"
};
const flyMailViewCommand = (scope, conversationId) => scope === "friend" ? conversationId ? `/飞信 会话 ${conversationId}` : "/飞信" : `/飞信 ${{
	master: "师门",
	guild: "宗门",
	companion: "道侣",
	team: "队伍"
}[scope]}`;
function flyMailDraft(scope, targetUid, conversationId) {
	if (scope === "friend") return targetUid ? `/发飞信 ${targetUid} ${conversationId ? `[会话:${conversationId}] ` : ""}` : "/我的好友";
	return `/发${flyMailLabels[scope]} `;
}
function flyMailTime(value, now = Date.now()) {
	const time = parseGameTime(value);
	const current = parseGameTime(now);
	if (!time || !current) return "时间未知";
	return time.format(time.isSame(current, "day") ? "HH:mm" : time.year() === current.year() ? "MM-DD HH:mm" : "YYYY-MM-DD HH:mm");
}
function flyMailConversationQuote(item, viewerUid) {
	const own = item.senderUid === viewerUid;
	return section({
		title: own ? "我" : item.senderName,
		suffix: own ? "· 发出" : "· 收到",
		lines: [`时间：${flyMailTime(item.createdAt)}`, item.contentReviewed === true ? item.content : "正文暂不可展示。"],
		actions: !own && item.senderUid > 0 && item.conversationId > 0 ? [{
			label: "回复",
			command: flyMailDraft("friend", item.senderUid, item.conversationId),
			autoEnter: false
		}] : []
	});
}
function flyMailQuote(item, viewerUid) {
	const own = item.senderUid === viewerUid;
	const label = [
		"master",
		"guild",
		"team"
	].includes(item.scope) ? `回复${flyMailLabels[item.scope].replace("飞信", "")}` : "回复";
	return createQuoteMarkdown([
		`${own ? "我" : item.senderName} · ${flyMailTime(item.createdAt)}`,
		"",
		item.contentReviewed === true ? item.content : "正文暂不可展示。"
	], !own && item.senderUid > 0 && item.conversationId > 0 ? [{
		label,
		command: flyMailDraft(item.scope, item.senderUid)
	}] : []);
}
function parseFlyMailNotice(raw) {
	if (!raw || typeof raw !== "object") return;
	const item = raw;
	if (typeof item.scope !== "string" || !Object.hasOwn(flyMailLabels, item.scope) || ![
		"messageId",
		"conversationId",
		"senderUid"
	].every((key) => typeof item[key] === "number" && Number.isSafeInteger(item[key]) && Number(item[key]) > 0) || typeof item.senderName !== "string" || typeof item.content !== "string" || typeof item.createdAt !== "string" || !parseGameTime(item.createdAt)) return;
	return item;
}
const flyMailPrivateReminder = "请私聊机器人发送 /飞信 查看。";
function flyMailNoticeQuote(item, viewerUid, historyTime) {
	const view = {
		label: item?.scope === "friend" ? "查看会话" : "查看飞信",
		command: item ? flyMailViewCommand(item.scope, item.conversationId) : "/飞信",
		autoEnter: false
	};
	if (item?.contentReviewed !== true) return section({
		title: "旧飞信记录",
		lines: [...historyTime ? [`时间：${historyTime}`] : [], "状态：正文暂不可展示。"],
		actions: [view]
	});
	const own = item.senderUid === viewerUid;
	const sender = item.senderNameReviewed === true ? item.senderName : `道友（UID ${item.senderUid}）`;
	const actions = [view];
	if (!own) actions.push({
		label: "回复",
		command: flyMailDraft(item.scope, item.senderUid, item.conversationId),
		autoEnter: false
	});
	return section({
		title: flyMailLabels[item.scope],
		lines: [
			...historyTime ? [`时间：${historyTime}`, `发件人：${own ? "我" : sender}`] : [`发件人：${own ? "我" : sender}`, `时间：${flyMailTime(item.createdAt)}`],
			"",
			item.content
		],
		actions
	});
}
function flyMailHistoryNoticeData(item, viewerUid) {
	return FormatGui({
		mention: false,
		bar: false,
		content: Format.createMarkdown().addBlockquote(flyMailNoticeQuote(item, viewerUid))
	}).format.value;
}
function flyMailNoticeData(raw, viewerUid) {
	const item = parseFlyMailNotice(raw);
	return item?.senderUid === viewerUid ? void 0 : flyMailHistoryNoticeData(item, viewerUid);
}

//#endregion
export { flyMailConversationQuote, flyMailDraft, flyMailHistoryNoticeData, flyMailLabels, flyMailNoticeData, flyMailNoticeQuote, flyMailPrivateReminder, flyMailQuote, flyMailTime, flyMailViewCommand, parseFlyMailNotice };