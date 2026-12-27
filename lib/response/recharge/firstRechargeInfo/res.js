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
	try {
		const response = await runRobotBusiness(e, "recharge.first-info", {}, parseBackendFirstRechargeInfo, next, async (reply) => {
			await message.send(FormatGui({
				...common,
				content: Format.createMarkdown().addText(reply.text)
			}));
		});
		if (response.handled) return false;
		const { tiers } = response.data;
		if (tiers.some((tier) => tier.status === "claimable")) common.footer.unshift({
			label: "一键领取全部首充奖励",
			command: "/领取礼包奖励 全部",
			autoEnter: false
		});
		const content = Format.createMarkdown().addText("条件：按首次充值金额解锁").addNewline();
		const requestedPage = Number(e.MessageText.trim().match(/\s+(\d+)$/)?.[1] ?? 1);
		const total = Math.max(1, Math.ceil(tiers.length / 5));
		const current = Math.max(1, Math.min(total, requestedPage));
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
			nav: {
				current,
				total,
				command: `${entry} {page}`,
				autoEnter: false
			}
		}));
		return true;
	} catch (error) {
		logger.error("查询首充奖励失败:", error);
		await message.send(FormatGui({
			...common,
			content: Format.createMarkdown().addText("状态：首充奖励暂未获取"),
			keyboard: [{
				label: "刷新",
				command: entry,
				autoEnter: false
			}]
		}));
		return false;
	}
}
var res_default = onResponse(selects, showFirstRecharge);

//#endregion
export { res_default as default, showFirstRecharge };