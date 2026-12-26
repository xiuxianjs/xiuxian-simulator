import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseRobotGuildShopExchange } from "../../../api/bot/guild-shop-robot-query.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { guildBack, shopBack, shopFeedback } from "../shop/feedback.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/guild/exchange/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const match = e.MessageText?.match(/宗门商店兑换\s+(\d+)/);
	const itemIndex = match ? parseInt(match[1], 10) : null;
	const operation = "guild.shop-exchange";
	const feedback = shopFeedback(e, operation, itemIndex !== null);
	const loaded = await runRobotBusiness(e, operation, { itemIndex }, parseRobotGuildShopExchange, next, feedback.render, void 0, feedback.handleError).catch(async () => {
		await feedback.failed();
		return { handled: true };
	});
	if (loaded.handled) return;
	const { data } = loaded;
	if (data.outcome === "usage") {
		await message.send(buildBubble({
			...feedback.frame,
			sections: [{ lines: ["状态：请指定商品编号", "请先查看当前宗门商店，选择本次列表中的有效商品编号，再决定兑换。"] }],
			footer: [shopBack, guildBack]
		}));
		return;
	}
	const receipt = data.receipt;
	const delta = receipt.contributionDelta;
	await message.send(buildBubble({
		...feedback.frame,
		title: "宗门商店 · 兑换",
		sections: [{ lines: [
			"状态：兑换成功",
			"商品编号：" + itemIndex,
			"获得：" + receipt.itemName + " × " + receipt.quantity,
			"贡献点净变化：" + (delta > 0 ? "+" : "") + delta,
			"宗门声望 +" + receipt.prestigeGain,
			"今日剩余声望获取次数：" + receipt.remainingDailyCount + "/3",
			...receipt.remainingDailyCount === 0 ? ["今日声望获取次数已达上限，仍可兑换其他商品。"] : []
		] }],
		footer: [{
			...shopBack,
			label: "查看商品与余额"
		}, guildBack]
	}));
});

//#endregion
export { res_default as default };