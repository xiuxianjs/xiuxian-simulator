import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { FormatGui } from "../../../utils/messageHelper.js";
import { section } from "../../presentation/sections.js";
import { displayCurrencyText } from "../../../constants/currency.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseBackendFirstRechargeInfo } from "../../../api/bot/first-recharge-queries.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { Format, logger, onResponse, useEvent } from "alemonjs";

//#region src/response/recharge/firstRechargeInfo/res.ts
async function showFirstRecharge(e) {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const entry = /^(?:[/#＃!！])?充值/.test(e.MessageText.trim()) ? "/充值 首充礼包" : "/礼包奖励";
	const common = {
		isPrivate: isPrivateEvent(e),
		bid: e.UserId,
		title: "首充奖励",
		footer: [{
			label: "返回权益",
			command: "/我的权益",
			autoEnter: false
		}, {
			label: "返回充值",
			command: "/充值",
			autoEnter: false
		}]
	};
	const requestedPage = Number(e.MessageText.trim().match(/\s+(\d+)$/)?.[1] ?? 1);
	const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
	const failure = async (reason) => {
		await message.send(FormatGui({
			...common,
			content: Format.createMarkdown().addText("状态：首充奖励暂未获取").addNewline().addText(reason),
			footer: [{
				label: "刷新本页",
				command: page === 1 ? entry : entry + " " + page,
				autoEnter: false
			}, ...common.footer]
		}));
	};
	try {
		const response = await runRobotBusiness(e, "recharge.first-info", {}, parseBackendFirstRechargeInfo, next, (reply) => failure(reply.text));
		if (response.handled) return false;
		const { tiers } = response.data;
		const available = tiers.filter((tier) => tier.status === "claimable").length;
		const received = tiers.filter((tier) => tier.status === "claimed").length;
		const content = Format.createMarkdown();
		if (available) {
			content.addText(`状态：可领取 ${available} 档，已领取 ${received} 档`).addNewline();
			common.footer.unshift({
				label: "一键领取全部首充奖励",
				command: "/领取礼包奖励 全部",
				autoEnter: false
			});
		} else if (tiers.length) content.addText(received === tiers.length ? "状态：全部已领取" : "状态：暂无可领奖励").addNewline();
		if (tiers.length) content.addText("条件：符合活动规则的单笔实付达到档位金额").addNewline();
		const total = Math.max(1, Math.ceil(tiers.length / 5));
		const current = Math.max(1, Math.min(total, page));
		const statusText = {
			claimable: "可领取",
			claimed: "已领取",
			locked: "未解锁"
		};
		if (!tiers.length) content.addText("状态：暂无首充奖励");
		for (const tier of tiers.slice((current - 1) * 5, current * 5)) content.addBlockquote(section({
			title: `${tier.tierAmountYuan}元档`,
			lines: [`状态：${statusText[tier.status]}`, `奖励：${displayCurrencyText(tier.rewardText)}`]
		}));
		await message.send(FormatGui({
			...common,
			content,
			nav: total > 1 ? {
				current,
				total,
				count: tiers.length,
				command: `${entry} {page}`,
				autoEnter: false
			} : void 0
		}));
		return true;
	} catch (error) {
		logger.error("查询首充奖励失败:", error);
		await failure("请刷新本页查看最新领取状态。");
		return false;
	}
}
var res_default = onResponse(selects, showFirstRecharge);

//#endregion
export { res_default as default, showFirstRecharge };