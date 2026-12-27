import { formatGameTime } from "../../utils/gameTime.js";
import { originSuffix } from "../detailOrigin.js";

//#region src/response/email/view.ts
const categoryLabels = {
	treasure_fragment: "宝物碎片",
	money: "货币",
	currency: "货币",
	lootbox: "礼盒",
	equipment: "装备",
	skill_book: "功法",
	skill: "功法",
	soul_artifact: "本命物",
	item: "道具",
	prop: "道具",
	material: "材料",
	recipe: "丹方",
	title: "称号"
};
const backToMail = {
	label: "返回邮件列表",
	command: "/我的邮件"
};
const backToMore = {
	label: "返回更多",
	command: "/更多"
};
function emailText(value, fallback) {
	return (value ?? "").trim().length === 0 ? fallback : value ?? fallback;
}
function formatGoods(goods) {
	if (!goods.length) return "无";
	return goods.map((item) => `【${categoryLabels[item?.category ?? ""] ?? "物品"}】${emailText(item?.name, "神秘物品")} ×${item?.quantity ?? 1}`).join("、");
}
function emailFacts(mail) {
	const read = mail.state === 1 ? "未读" : mail.state === 2 || mail.state === 3 ? "已读" : mail.state === 4 ? "已删除" : "未知";
	const attachment = !mail.goodsList.length ? "无附件" : mail.state === 3 ? "已领取" : mail.canClaim ? "待领取" : "当前不可领取";
	return {
		title: emailText(mail.name, "未命名邮件"),
		id: mail.emailId,
		lines: [
			`阅读状态：${read}`,
			`时间：${formatGameTime(mail.time, "YYYY-MM-DD HH:mm:ss", "时间未知")}`,
			`附件状态：${attachment}`,
			...mail.subtitle ? [`副标题：${mail.subtitle}`] : []
		],
		goods: formatGoods(mail.goodsList)
	};
}
function emailActions(mail, showDetail, page = 1) {
	if (showDetail) return [{
		label: "查看详情",
		command: `/查看邮件 ${mail.emailId}${originSuffix(page)}`
	}];
	return [...mail.canClaim ? [{
		label: "领取附件",
		command: `/领取邮件 ${mail.emailId}`
	}] : [], ...mail.canDelete ? [{
		label: "删除邮件",
		command: `/删除邮件 ${mail.emailId}`
	}] : []];
}

//#endregion
export { backToMail, backToMore, emailActions, emailFacts, emailText };