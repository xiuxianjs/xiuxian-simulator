import { FormatGui, createQuoteMarkdown } from "../../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../../utils/useMessage.js";
import { selects } from "../../../config.js";
import { runRobotBusiness } from "../../../robotBusiness.js";
import { parseBackendShopList } from "../../../../api/bot/shop-queries.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/shop/playerShop/list/res.ts
/** 共享导航 */
const SHOP_HEADER = [
	{
		label: "小店列表",
		command: "/小店"
	},
	{
		label: "我的小店",
		command: "/我的小店"
	},
	{
		label: "珍宝楼",
		command: "/珍宝楼"
	}
];
/**
* 小店列表指令
* - 指令格式：/小店 [页码]
* - 按热度排序展示所有营业中的店铺
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const m = (e.MessageText ?? "").trim().match(/小店(?:\s*(\d+))?/);
	const page = m?.[1] ? Math.max(1, Number(m[1])) : 1;
	const [, next] = useEvent();
	const back = {
		label: "返回珍宝楼",
		command: "/珍宝楼",
		autoEnter: false
	};
	const frame = {
		isPrivate,
		bid,
		title: "修仙小店"
	};
	const sendFailure = async (text) => {
		await message.send(FormatGui({
			...frame,
			content: Format.createMarkdown().addText("状态：加载失败").addNewline().addText(text),
			footer: [{
				label: "刷新本页",
				command: "/小店 " + page,
				autoEnter: false
			}, back]
		}));
	};
	try {
		const loaded = await runRobotBusiness(e, "player-shop.list", { page: String(page) }, parseBackendShopList, next, async (reply) => {
			await sendFailure(reply.text);
		});
		if (loaded.handled) return;
		const { data, pagination } = loaded.data;
		const { currentPage, totalPages, total } = pagination;
		const content = Format.createMarkdown();
		const footer = [{
			label: "坊市交易",
			command: "/更多 交易",
			autoEnter: false
		}, back];
		if (!data.length) {
			content.addText(total ? "状态：本页已失效，请查看末页" : "状态：暂无开张的小店");
			if (total && totalPages > 0) footer.unshift({
				label: "查看末页",
				command: "/小店 " + totalPages,
				autoEnter: false
			});
		} else content.addText(`状态：共 ${total} 家小店，按热度排序`).addNewline();
		for (const shop of data) content.addBlockquote(createQuoteMarkdown([
			`${shop.shopName} #${shop.shopId}`,
			`店主：${shop.ownerName} #${shop.userId}`,
			`等级：${shop.levelName}（Lv.${shop.level}）`,
			`热度：${shop.heatScore} · 在售：${shop.activeListings}件 · 成交：${shop.totalSales}笔`
		], [{
			label: "查看店铺",
			command: "/逛店 " + shop.userId,
			autoEnter: false
		}]));
		await message.send(FormatGui({
			...frame,
			header: SHOP_HEADER.slice(0, 2),
			content,
			footer,
			nav: data.length ? {
				current: currentPage,
				total: totalPages,
				count: total,
				command: "/小店 {page}",
				autoEnter: false
			} : void 0
		}));
	} catch {
		await sendFailure("获取店铺列表失败");
	}
});

//#endregion
export { res_default as default };